"""
ai_engine.py — Lightweight CPU-friendly AI pipeline for summaries, TF-IDF tags, action items, and chapters.

Connects to:
- main.py (called when creating a meeting or clicking "Regenerate AI Notes")
- Uses `scikit-learn` TfidfVectorizer by default for fast, low-RAM extractive summaries, tags, and chapters
  (ideal for Render's 512MB free tier).
- Optional `t5-small` support can be enabled via `ENABLE_T5=true` when `transformers` + `torch` are installed.
"""

import os
import re
from typing import Any, Dict, List, Optional

from sklearn.feature_extraction.text import TfidfVectorizer

# Disabled by default so Render free tier runs cleanly without PyTorch; set ENABLE_T5=true on higher compute
ENABLE_T5 = os.getenv("ENABLE_T5", "false").lower() == "true"
T5_MODEL_NAME = os.getenv("T5_MODEL_NAME", "t5-small")
TORCH_DEVICE = "cpu"

_t5_tokenizer = None
_t5_model = None
_t5_load_attempted = False

# Regex cues for detecting follow-up commitments inside spoken sentences
ACTION_CUE_RE = re.compile(
    r"\b(will|i'll|we'll|need to|going to|action item|todo|follow up|let's|make sure|send|schedule|update|fix|deploy|review|share|prepare|create)\b",
    re.IGNORECASE,
)

# Regex cues for extracting simple due dates like "by Friday" or "next week"
DUE_DATE_RE = re.compile(
    r"\b(by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|eod|end of day|end of week)|next\s+week|tomorrow)\b",
    re.IGNORECASE,
)


def _load_t5_model():
    """
    Optional lazy-loader for `t5-small` on CPU.
    Only runs if ENABLE_T5=true and `transformers` + `torch` are installed.
    """
    global _t5_tokenizer, _t5_model, _t5_load_attempted
    if _t5_load_attempted or not ENABLE_T5:
        return _t5_tokenizer, _t5_model

    _t5_load_attempted = True
    try:
        import torch
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

        _t5_tokenizer = AutoTokenizer.from_pretrained(T5_MODEL_NAME)
        _t5_model = AutoModelForSeq2SeqLM.from_pretrained(T5_MODEL_NAME)
        _t5_model.to(torch.device(TORCH_DEVICE))
        _t5_model.eval()
    except Exception as exc:
        # Fall back smoothly to TF-IDF extractive summary if offline or out of memory
        print(f"[ai_engine] T5 load skipped ({exc}); using extractive fallback.")
        _t5_tokenizer = None
        _t5_model = None

    return _t5_tokenizer, _t5_model


def _extractive_summary(segments: List[Dict[str, Any]], max_sentences: int = 3) -> str:
    """
    Default zero-PyTorch summary using TF-IDF sentence scoring.
    Ranks transcript lines by keyword importance and returns the top sentences in order.
    """
    texts = [s["text"].strip() for s in segments if s.get("text", "").strip()]
    if not texts:
        return "No transcript content available to summarize."
    if len(texts) <= max_sentences:
        return " ".join(texts)

    try:
        vectorizer = TfidfVectorizer(stop_words="english")
        matrix = vectorizer.fit_transform(texts)
        scores = matrix.sum(axis=1).A1
        top_indices = sorted(scores.argsort()[-max_sentences:][::-1])
        return " ".join(texts[i] for i in top_indices)
    except ValueError:
        return " ".join(texts[:max_sentences])


def generate_summary(segments: List[Dict[str, Any]]) -> str:
    """
    Summarize transcript segments using TF-IDF extractive scoring by default,
    or `t5-small` on CPU when ENABLE_T5=true is set.
    """
    if not segments:
        return "No transcript available yet. Upload or paste a transcript to generate AI notes."

    tokenizer, model = _load_t5_model()
    if tokenizer is None or model is None:
        return _extractive_summary(segments)

    # Combine lines as "Speaker: text" and keep within T5's 512-token input window
    joined = " ".join(f"{s['speaker']}: {s['text']}" for s in segments)
    prompt = "summarize: " + joined[:2200]

    try:
        import torch

        inputs = tokenizer(prompt, return_tensors="pt", max_length=512, truncation=True)
        input_ids = inputs["input_ids"].to(torch.device(TORCH_DEVICE))
        with torch.no_grad():
            output_ids = model.generate(
                input_ids,
                max_new_tokens=110,
                min_length=25,
                num_beams=2,
                no_repeat_ngram_size=3,
                early_stopping=True,
            )
        summary = tokenizer.decode(output_ids[0], skip_special_tokens=True).strip()
        return summary or _extractive_summary(segments)
    except Exception as exc:
        print(f"[ai_engine] T5 inference failed ({exc}); using extractive fallback.")
        return _extractive_summary(segments)


def extract_tags_tfidf(segments: List[Dict[str, Any]], top_k: int = 5) -> List[str]:
    """
    Extract the most representative topic tags from transcript text using TF-IDF.
    Speaker names are excluded so tags describe meeting topics, not people.
    """
    texts = [s["text"].strip() for s in segments if s.get("text", "").strip()]
    if not texts:
        return []

    speaker_tokens = {
        word.lower()
        for s in segments
        for word in s.get("speaker", "").split()
        if len(word) > 1
    }

    try:
        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            max_features=40,
        )
        matrix = vectorizer.fit_transform(texts)
        feature_names = vectorizer.get_feature_names_out()
        scores = matrix.sum(axis=0).A1

        ranked = sorted(zip(feature_names, scores), key=lambda pair: pair[1], reverse=True)
        tags: List[str] = []
        for term, _score in ranked:
            words = term.lower().split()
            if any(w in speaker_tokens or w.isdigit() or len(w) < 3 for w in words):
                continue
            # Skip near-duplicate 2-word phrase if its root word is already selected
            term_lower = term.lower()
            if any(term_lower in existing.lower() or existing.lower() in term_lower for existing in tags):
                continue
            tags.append(term.title() if len(term) > 3 else term.upper())
            if len(tags) >= top_k:
                break
        return tags
    except ValueError:
        return []


def extract_action_items(segments: List[Dict[str, Any]], max_items: int = 5) -> List[Dict[str, Optional[str]]]:
    """
    Scan transcript lines for commitment verbs and extract structured action items.
    """
    items: List[Dict[str, Optional[str]]] = []
    seen_texts = set()

    for seg in segments:
        # Split multi-sentence lines so each action item stays concise
        sentences = re.split(r"(?<=[.!?])\s+", seg.get("text", "").strip())
        for sentence in sentences:
            cleaned = sentence.strip()
            if len(cleaned) < 12 or not ACTION_CUE_RE.search(cleaned):
                continue
            normalized = cleaned.lower()
            if normalized in seen_texts:
                continue
            seen_texts.add(normalized)

            due_match = DUE_DATE_RE.search(cleaned)
            due_date = due_match.group(1).capitalize() if due_match else None

            items.append({
                "text": cleaned,
                "assignee": seg.get("speaker") or None,
                "due_date": due_date,
            })
            if len(items) >= max_items:
                return items

    return items


def build_chapters(segments: List[Dict[str, Any]], max_chapters: int = 4) -> List[Dict[str, Any]]:
    """
    Group chronological transcript segments into 2-4 topic chapters for the outline panel.
    """
    if not segments:
        return []

    chunk_count = min(max_chapters, max(1, len(segments) // 2))
    chunk_size = max(1, (len(segments) + chunk_count - 1) // chunk_count)
    chapters: List[Dict[str, Any]] = []

    for i in range(0, len(segments), chunk_size):
        block = segments[i : i + chunk_size]
        block_tags = extract_tags_tfidf(block, top_k=2)
        title = " & ".join(block_tags) if block_tags else f"Part {len(chapters) + 1}"
        chapters.append({
            "title": title,
            "start_time": block[0]["start_time"],
            "summary": block[0]["text"][:160].strip(),
        })

    return chapters


def analyze_transcript(segments: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Run the full AI notes pipeline (T5 summary + TF-IDF tags + action items + chapters).
    """
    return {
        "summary": generate_summary(segments),
        "tags": extract_tags_tfidf(segments, top_k=5),
        "action_items": extract_action_items(segments, max_items=5),
        "chapters": build_chapters(segments, max_chapters=4),
    }
