"""
main.py — FastAPI application defining all REST endpoints for meetings, transcripts, action items, search, and export.

Connects to:
- database.py (creates SQLite tables & injects DB sessions via `get_db`)
- models.py & schemas.py (reads/writes ORM objects and validates JSON payloads)
- parser.py (parses uploaded/pasted .txt, .vtt, .json transcripts)
- ai_engine.py (runs `t5-small` summarization + TF-IDF tags + action-item extraction)
- seed.py (creates sample WAV audio and seeds initial meetings on first run)
"""

from contextlib import asynccontextmanager
import os
from typing import List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

import ai_engine
import parser as transcript_parser
from database import Base, SessionLocal, engine, get_db
from models import ActionItem, Meeting, SegmentComment, TranscriptSegment
from schemas import (
    ActionItemCreate,
    ActionItemOut,
    ActionItemUpdate,
    CommentCreate,
    CommentOut,
    GlobalSearchHit,
    MeetingCreate,
    MeetingDetailOut,
    MeetingListOut,
    MeetingUpdate,
    SegmentOut,
    SegmentUpdate,
)
from seed import STATIC_DIR, ensure_sample_audio, seed_database

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB safety limit for uploaded transcripts


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite tables, sample WAV audio, and seed data when the server starts."""
    Base.metadata.create_all(bind=engine)
    ensure_sample_audio()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title="Fireflies Clone API", version="1.0.0", lifespan=lifespan)

# Allow local Next.js dev server and optional deployed frontend URL(s) via FRONTEND_ORIGIN
allowed_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
extra_origins = os.getenv("FRONTEND_ORIGIN", "")
for origin in extra_origins.split(","):
    cleaned = origin.strip().rstrip("/")
    if cleaned and cleaned not in allowed_origins:
        allowed_origins.append(cleaned)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure static/ exists before mounting so FastAPI starts cleanly in fresh environments
os.makedirs(STATIC_DIR, exist_ok=True)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def _save_parsed_meeting(
    db: Session,
    title: str,
    participants: List[str],
    parsed: dict,
    run_ai: bool,
    meeting_date=None,
) -> Meeting:
    """
    Shared helper that persists a new Meeting along with its parsed segments,
    AI-generated summary, TF-IDF tags, chapters, and extracted action items.
    """
    segments_data = parsed["segments"]
    merged_participants = participants or parsed["participants"] or ["Alex Rivera"]

    if run_ai and segments_data:
        ai_result = ai_engine.analyze_transcript(segments_data)
    else:
        ai_result = {
            "summary": "Meeting created without transcript analysis.",
            "tags": [],
            "action_items": [],
            "chapters": [],
        }

    meeting = Meeting(
        title=title.strip(),
        duration_seconds=parsed["duration_seconds"],
        participants=merged_participants,
        summary=ai_result["summary"],
        tags=ai_result["tags"],
        chapters=ai_result["chapters"],
        audio_url="/static/sample_meeting.wav",
    )
    if meeting_date is not None:
        meeting.meeting_date = meeting_date

    db.add(meeting)
    db.flush()

    for seg in segments_data:
        db.add(TranscriptSegment(
            meeting_id=meeting.id,
            speaker=seg["speaker"],
            start_time=seg["start_time"],
            end_time=seg["end_time"],
            text=seg["text"],
        ))

    for task in ai_result["action_items"]:
        db.add(ActionItem(
            meeting_id=meeting.id,
            text=task["text"],
            assignee=task.get("assignee"),
            due_date=task.get("due_date"),
        ))

    db.commit()
    db.refresh(meeting)
    return meeting


@app.get("/health")
def health_check():
    """Simple health probe for local checks and Render deployments."""
    return {"status": "ok"}


# ---------- Meetings CRUD & Filtering ----------

@app.get("/meetings", response_model=List[MeetingListOut])
def list_meetings(
    q: Optional[str] = Query(None, description="Search title, summary, or participants"),
    participant: Optional[str] = Query(None, description="Filter by participant name"),
    tag: Optional[str] = Query(None, description="Filter by topic/tag"),
    date_from: Optional[str] = Query(None, description="Filter YYYY-MM-DD onwards"),
    date_to: Optional[str] = Query(None, description="Filter up to YYYY-MM-DD"),
    sort: str = Query("newest", pattern="^(newest|oldest)$"),
    db: Session = Depends(get_db),
):
    """
    Return the meetings library filtered by search text, participant, tag, or date range.
    """
    order = Meeting.meeting_date.desc() if sort == "newest" else Meeting.meeting_date.asc()
    meetings = db.query(Meeting).order_by(order).all()

    results: List[Meeting] = []
    q_lower = q.lower().strip() if q else ""
    part_lower = participant.lower().strip() if participant else ""
    tag_lower = tag.lower().strip() if tag else ""

    for m in meetings:
        if q_lower:
            haystack = f"{m.title} {m.summary} {' '.join(m.participants)} {' '.join(m.tags)}".lower()
            if q_lower not in haystack:
                continue
        if part_lower and not any(part_lower in p.lower() for p in m.participants):
            continue
        if tag_lower and not any(tag_lower == t.lower() for t in m.tags):
            continue

        date_str = m.meeting_date.strftime("%Y-%m-%d")
        if date_from and date_str < date_from:
            continue
        if date_to and date_str > date_to:
            continue

        results.append(m)

    return results


@app.get("/meetings/{meeting_id}", response_model=MeetingDetailOut)
def get_meeting(meeting_id: int, db: Session = Depends(get_db)):
    """Fetch a single meeting with its full transcript, AI summary, chapters, and action items."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return meeting


@app.post("/meetings", response_model=MeetingDetailOut, status_code=201)
def create_meeting(payload: MeetingCreate, db: Session = Depends(get_db)):
    """Create a meeting from a form or pasted transcript text."""
    parsed = transcript_parser.parse_plain_text(payload.transcript_text) if payload.transcript_text.strip() else {
        "segments": [],
        "participants": [],
        "duration_seconds": 0,
    }
    clean_participants = [p.strip() for p in payload.participants if p.strip()]
    return _save_parsed_meeting(
        db=db,
        title=payload.title,
        participants=clean_participants,
        parsed=parsed,
        run_ai=payload.run_ai,
        meeting_date=payload.meeting_date,
    )


@app.post("/meetings/upload", response_model=MeetingDetailOut, status_code=201)
async def upload_meeting_transcript(
    title: str = Form(...),
    participants: str = Form(""),
    run_ai: bool = Form(True),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """Upload a .txt, .vtt, or .json transcript file, parse it, and generate AI notes."""
    filename = file.filename or "transcript.txt"
    if not filename.lower().endswith((".txt", ".vtt", ".json")):
        raise HTTPException(status_code=400, detail="Only .txt, .vtt, and .json files are supported.")

    raw_bytes = await file.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 5MB upload limit.")

    try:
        raw_text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        raw_text = raw_bytes.decode("latin-1")

    try:
        parsed = transcript_parser.parse_transcript_file(filename, raw_text)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse transcript file: {exc}")

    if not parsed["segments"]:
        raise HTTPException(status_code=400, detail="Uploaded file contained no readable transcript lines.")

    participant_list = [p.strip() for p in participants.split(",") if p.strip()]
    return _save_parsed_meeting(
        db=db,
        title=title,
        participants=participant_list,
        parsed=parsed,
        run_ai=run_ai,
    )


@app.patch("/meetings/{meeting_id}", response_model=MeetingDetailOut)
def update_meeting(meeting_id: int, payload: MeetingUpdate, db: Session = Depends(get_db)):
    """Edit meeting metadata such as title, participants, summary, or tags."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    if payload.title is not None:
        meeting.title = payload.title.strip()
    if payload.participants is not None:
        meeting.participants = [p.strip() for p in payload.participants if p.strip()]
    if payload.summary is not None:
        meeting.summary = payload.summary
    if payload.tags is not None:
        meeting.tags = [t.strip() for t in payload.tags if t.strip()]

    db.commit()
    db.refresh(meeting)
    return meeting


@app.delete("/meetings/{meeting_id}")
def delete_meeting(meeting_id: int, db: Session = Depends(get_db)):
    """Delete a meeting and cascade-remove all transcript segments, comments, and action items."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    db.delete(meeting)
    db.commit()
    return {"deleted": True, "id": meeting_id}


@app.post("/meetings/{meeting_id}/regenerate-ai", response_model=MeetingDetailOut)
def regenerate_ai_notes(meeting_id: int, db: Session = Depends(get_db)):
    """Re-run T5 summary and TF-IDF tag extraction on an existing meeting's transcript."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    segments_data = [
        {"speaker": s.speaker, "start_time": s.start_time, "end_time": s.end_time, "text": s.text}
        for s in meeting.segments
    ]
    ai_result = ai_engine.analyze_transcript(segments_data)
    meeting.summary = ai_result["summary"]
    meeting.tags = ai_result["tags"]
    meeting.chapters = ai_result["chapters"]

    db.commit()
    db.refresh(meeting)
    return meeting


# ---------- Action Items CRUD ----------

@app.post("/meetings/{meeting_id}/action-items", response_model=ActionItemOut, status_code=201)
def add_action_item(meeting_id: int, payload: ActionItemCreate, db: Session = Depends(get_db)):
    """Create a new action item attached to a meeting."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    item = ActionItem(
        meeting_id=meeting_id,
        text=payload.text.strip(),
        assignee=payload.assignee.strip() if payload.assignee else None,
        due_date=payload.due_date.strip() if payload.due_date else None,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.patch("/action-items/{item_id}", response_model=ActionItemOut)
def update_action_item(item_id: int, payload: ActionItemUpdate, db: Session = Depends(get_db)):
    """Edit an action item's text, assignee, due date, or completion checkbox."""
    item = db.query(ActionItem).filter(ActionItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Action item not found")

    if payload.text is not None:
        item.text = payload.text.strip()
    if payload.assignee is not None:
        item.assignee = payload.assignee.strip() or None
    if payload.due_date is not None:
        item.due_date = payload.due_date.strip() or None
    if payload.is_completed is not None:
        item.is_completed = payload.is_completed

    db.commit()
    db.refresh(item)
    return item


@app.delete("/action-items/{item_id}")
def delete_action_item(item_id: int, db: Session = Depends(get_db)):
    """Remove an action item."""
    item = db.query(ActionItem).filter(ActionItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Action item not found")

    db.delete(item)
    db.commit()
    return {"deleted": True, "id": item_id}


# ---------- Transcript Highlights & Comments ----------

@app.patch("/segments/{segment_id}", response_model=SegmentOut)
def update_segment(segment_id: int, payload: SegmentUpdate, db: Session = Depends(get_db)):
    """Toggle highlight status or edit text/speaker on a transcript line."""
    seg = db.query(TranscriptSegment).filter(TranscriptSegment.id == segment_id).first()
    if not seg:
        raise HTTPException(status_code=404, detail="Transcript segment not found")

    if payload.is_highlighted is not None:
        seg.is_highlighted = payload.is_highlighted
    if payload.text is not None:
        seg.text = payload.text.strip()
    if payload.speaker is not None:
        seg.speaker = payload.speaker.strip()

    db.commit()
    db.refresh(seg)
    return seg


@app.post("/segments/{segment_id}/comments", response_model=CommentOut, status_code=201)
def add_segment_comment(segment_id: int, payload: CommentCreate, db: Session = Depends(get_db)):
    """Add an inline comment/note to a transcript line."""
    seg = db.query(TranscriptSegment).filter(TranscriptSegment.id == segment_id).first()
    if not seg:
        raise HTTPException(status_code=404, detail="Transcript segment not found")

    comment = SegmentComment(segment_id=segment_id, author=payload.author.strip(), text=payload.text.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


@app.delete("/comments/{comment_id}")
def delete_comment(comment_id: int, db: Session = Depends(get_db)):
    """Delete a comment from a transcript segment."""
    comment = db.query(SegmentComment).filter(SegmentComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    db.delete(comment)
    db.commit()
    return {"deleted": True, "id": comment_id}


# ---------- Global Search & Export (Bonus Features) ----------

@app.get("/search", response_model=List[GlobalSearchHit])
def global_transcript_search(q: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    """Search across all transcript lines from every meeting in SQLite."""
    pattern = f"%{q.strip()}%"
    rows = (
        db.query(TranscriptSegment, Meeting)
        .join(Meeting, TranscriptSegment.meeting_id == Meeting.id)
        .filter(TranscriptSegment.text.ilike(pattern) | TranscriptSegment.speaker.ilike(pattern))
        .order_by(Meeting.meeting_date.desc(), TranscriptSegment.start_time.asc())
        .limit(40)
        .all()
    )

    return [
        GlobalSearchHit(
            meeting_id=meeting.id,
            meeting_title=meeting.title,
            meeting_date=meeting.meeting_date,
            segment_id=seg.id,
            speaker=seg.speaker,
            start_time=seg.start_time,
            text=seg.text,
        )
        for seg, meeting in rows
    ]


@app.get("/meetings/{meeting_id}/export")
def export_meeting(
    meeting_id: int,
    format: str = Query("md", pattern="^(md|txt)$"),
    db: Session = Depends(get_db),
):
    """Export meeting summary, action items, and timestamped transcript as .md or .txt."""
    meeting = db.query(Meeting).filter(Meeting.id == meeting_id).first()
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    def fmt_time(sec: float) -> str:
        total = int(sec)
        return f"{total // 60:02d}:{total % 60:02d}"

    lines = [
        f"# {meeting.title}" if format == "md" else meeting.title,
        f"Date: {meeting.meeting_date.strftime('%Y-%m-%d %H:%M UTC')}",
        f"Participants: {', '.join(meeting.participants)}",
        f"Tags: {', '.join(meeting.tags)}" if meeting.tags else "Tags: None",
        "",
        "## AI Summary" if format == "md" else "AI SUMMARY",
        meeting.summary,
        "",
        "## Action Items" if format == "md" else "ACTION ITEMS",
    ]

    for item in meeting.action_items:
        mark = "[x]" if item.is_completed else "[ ]"
        who = f" ({item.assignee})" if item.assignee else ""
        lines.append(f"- {mark} {item.text}{who}")

    lines.extend(["", "## Transcript" if format == "md" else "TRANSCRIPT"])
    for seg in meeting.segments:
        lines.append(f"[{fmt_time(seg.start_time)}] {seg.speaker}: {seg.text}")

    content = "\n".join(lines)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in meeting.title)[:40]
    media_type = "text/markdown" if format == "md" else "text/plain"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.{format}"'},
    )
