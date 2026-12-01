"""
parser.py — Regex-based transcript parser for .txt, .vtt, and .json uploads/pastes.

Connects to:
- main.py (called by `POST /meetings` and `POST /meetings/upload` to turn raw text/files
  into structured transcript segments before saving to SQLite and running ai_engine.py)
"""

import json
import math
import re
from typing import Any, Dict, List


# Matches "[00:01:23] Alice: Hello", "(01:23) Alice: Hello", or "00:01:23 - Alice: Hello"
LINE_WITH_TIME_AND_SPEAKER = re.compile(
    r"^[\[\(]?((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)[\]\)]?\s*(?:-|\|)?\s*([^:\n]{1,40}):\s*(.+)$"
)

# Matches "[00:01:23] Hello" when no speaker name is given
LINE_WITH_TIME_ONLY = re.compile(
    r"^[\[\(]?((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)[\]\)]?\s*(?:-|\|)?\s*(.+)$"
)

# Matches "Alice: Hello" when no timestamp is given
LINE_WITH_SPEAKER_ONLY = re.compile(
    r"^([A-Za-z][A-Za-z0-9 ._-]{0,35}):\s*(.+)$"
)

# Matches WebVTT cue headers such as "00:00:12.000 --> 00:00:18.500"
VTT_TIME_RANGE = re.compile(
    r"((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})"
)

# Matches WebVTT speaker tags like "<v Alice>Hello there</v>"
VTT_VOICE_TAG = re.compile(r"<v\s+([^>]+)>(.+)", re.IGNORECASE)
HTML_TAG_RE = re.compile(r"<[^>]+>")


def timestamp_to_seconds(ts: str) -> float:
    """
    Convert a timestamp string ('HH:MM:SS.mmm', 'MM:SS', etc.) into float seconds.
    """
    cleaned = ts.strip().replace(",", ".")
    parts = cleaned.split(":")
    try:
        if len(parts) == 3:
            hours, mins, secs = float(parts[0]), float(parts[1]), float(parts[2])
            return round(hours * 3600 + mins * 60 + secs, 2)
        if len(parts) == 2:
            mins, secs = float(parts[0]), float(parts[1])
            return round(mins * 60 + secs, 2)
        return round(float(cleaned), 2)
    except ValueError:
        return 0.0


def _estimate_duration(text: str) -> float:
    """Estimate spoken line duration (~2.5 words/sec, minimum 4 seconds) when end_time is absent."""
    word_count = max(1, len(text.split()))
    return round(max(4.0, word_count / 2.5), 2)


def _finalize_segments(raw_segments: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Sort segments chronologically, fill missing end_times, collect unique speakers,
    and calculate total meeting duration in seconds.
    """
    if not raw_segments:
        return {"segments": [], "participants": [], "duration_seconds": 0}

    segments = sorted(raw_segments, key=lambda s: s["start_time"])
    for idx, seg in enumerate(segments):
        if seg.get("end_time") is None or seg["end_time"] <= seg["start_time"]:
            if idx + 1 < len(segments) and segments[idx + 1]["start_time"] > seg["start_time"]:
                seg["end_time"] = segments[idx + 1]["start_time"]
            else:
                seg["end_time"] = round(seg["start_time"] + _estimate_duration(seg["text"]), 2)

    # Collect unique speaker names while keeping first-appearance order
    seen = set()
    participants: List[str] = []
    for seg in segments:
        speaker = seg["speaker"].strip() or "Speaker"
        seg["speaker"] = speaker
        if speaker not in seen:
            seen.add(speaker)
            participants.append(speaker)

    # Drop generic "Speaker" from participant chips if named speakers exist
    named = [p for p in participants if p.lower() != "speaker"]
    if named:
        participants = named

    total_seconds = max(30, int(math.ceil(segments[-1]["end_time"])))
    return {
        "segments": segments,
        "participants": participants,
        "duration_seconds": total_seconds,
    }


def parse_plain_text(raw_text: str) -> Dict[str, Any]:
    """
    Parse line-based .txt or pasted transcripts using regex patterns.
    Supports '[00:01:23] Alice: text', 'Alice: text', or plain sentences.
    """
    segments: List[Dict[str, Any]] = []
    running_time = 0.0

    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        match_ts_speaker = LINE_WITH_TIME_AND_SPEAKER.match(line)
        if match_ts_speaker:
            start = timestamp_to_seconds(match_ts_speaker.group(1))
            speaker = match_ts_speaker.group(2).strip()
            text = match_ts_speaker.group(3).strip()
            segments.append({"speaker": speaker, "start_time": start, "end_time": None, "text": text})
            running_time = start + _estimate_duration(text)
            continue

        match_ts_only = LINE_WITH_TIME_ONLY.match(line)
        if match_ts_only:
            start = timestamp_to_seconds(match_ts_only.group(1))
            text = match_ts_only.group(2).strip()
            segments.append({"speaker": "Speaker", "start_time": start, "end_time": None, "text": text})
            running_time = start + _estimate_duration(text)
            continue

        match_speaker = LINE_WITH_SPEAKER_ONLY.match(line)
        if match_speaker:
            speaker = match_speaker.group(1).strip()
            text = match_speaker.group(2).strip()
            dur = _estimate_duration(text)
            segments.append({
                "speaker": speaker,
                "start_time": round(running_time, 2),
                "end_time": round(running_time + dur, 2),
                "text": text,
            })
            running_time += dur
            continue

        # Fallback: plain sentence with no speaker or timestamp
        dur = _estimate_duration(line)
        segments.append({
            "speaker": "Speaker",
            "start_time": round(running_time, 2),
            "end_time": round(running_time + dur, 2),
            "text": line,
        })
        running_time += dur

    return _finalize_segments(segments)


def parse_vtt(raw_vtt: str) -> Dict[str, Any]:
    """
    Parse WebVTT (.vtt) subtitle/transcript files into speaker-labeled segments.
    """
    segments: List[Dict[str, Any]] = []
    lines = raw_vtt.splitlines()
    i = 0

    while i < len(lines):
        line = lines[i].strip()
        time_match = VTT_TIME_RANGE.search(line)
        if not time_match:
            i += 1
            continue

        start = timestamp_to_seconds(time_match.group(1))
        end = timestamp_to_seconds(time_match.group(2))
        i += 1

        # Gather all cue text lines until the next blank line
        cue_lines: List[str] = []
        while i < len(lines) and lines[i].strip():
            cue_lines.append(lines[i].strip())
            i += 1

        cue_text = " ".join(cue_lines).strip()
        if not cue_text:
            continue

        speaker = "Speaker"
        voice_match = VTT_VOICE_TAG.match(cue_text)
        if voice_match:
            speaker = voice_match.group(1).strip()
            cue_text = voice_match.group(2).strip()
        else:
            speaker_match = LINE_WITH_SPEAKER_ONLY.match(HTML_TAG_RE.sub("", cue_text))
            if speaker_match:
                speaker = speaker_match.group(1).strip()
                cue_text = speaker_match.group(2).strip()

        clean_text = HTML_TAG_RE.sub("", cue_text).strip()
        if clean_text:
            segments.append({
                "speaker": speaker,
                "start_time": start,
                "end_time": end,
                "text": clean_text,
            })

    return _finalize_segments(segments)


def parse_json_transcript(raw_json: str) -> Dict[str, Any]:
    """
    Parse JSON transcript uploads.
    Accepts either a list of segment objects or {"segments": [...]}.
    """
    data = json.loads(raw_json)
    items = data if isinstance(data, list) else data.get("segments") or data.get("transcript") or []
    segments: List[Dict[str, Any]] = []
    running_time = 0.0

    for item in items:
        if not isinstance(item, dict):
            continue
        text = str(item.get("text") or item.get("content") or "").strip()
        if not text:
            continue
        speaker = str(item.get("speaker") or item.get("name") or "Speaker").strip()

        raw_start = item.get("start_time", item.get("start", item.get("timestamp")))
        if isinstance(raw_start, (int, float)):
            start = float(raw_start)
        elif isinstance(raw_start, str) and raw_start.strip():
            start = timestamp_to_seconds(raw_start)
        else:
            start = round(running_time, 2)

        raw_end = item.get("end_time", item.get("end"))
        if isinstance(raw_end, (int, float)):
            end = float(raw_end)
        elif isinstance(raw_end, str) and raw_end.strip():
            end = timestamp_to_seconds(raw_end)
        else:
            end = round(start + _estimate_duration(text), 2)

        segments.append({"speaker": speaker, "start_time": start, "end_time": end, "text": text})
        running_time = max(running_time, end)

    return _finalize_segments(segments)


def parse_transcript_file(filename: str, raw_content: str) -> Dict[str, Any]:
    """
    Route an uploaded file (.vtt, .json, or .txt) to the matching parser.
    """
    lower_name = (filename or "").lower()
    if lower_name.endswith(".vtt"):
        return parse_vtt(raw_content)
    if lower_name.endswith(".json"):
        return parse_json_transcript(raw_content)
    return parse_plain_text(raw_content)
