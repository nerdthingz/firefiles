"""
schemas.py — Pydantic request and response models for FastAPI validation & serialization.

Connects to:
- models.py (reads ORM rows cleanly via `from_attributes=True`)
- main.py (validates incoming POST/PATCH payloads and shapes JSON sent to Next.js)
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


# ---------- Comments & Highlights ----------

class CommentCreate(BaseModel):
    """Payload for adding a note to a transcript segment."""
    author: str = "Alex Rivera"
    text: str = Field(..., min_length=1)


class CommentOut(BaseModel):
    """Serialized comment returned inside each transcript segment."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    segment_id: int
    author: str
    text: str
    created_at: datetime


# ---------- Transcript Segments ----------

class SegmentUpdate(BaseModel):
    """Payload for highlighting/unhighlighting or editing a transcript line."""
    is_highlighted: Optional[bool] = None
    text: Optional[str] = None
    speaker: Optional[str] = None


class SegmentOut(BaseModel):
    """Single transcript segment with timestamps (seconds) and nested comments."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    speaker: str
    start_time: float
    end_time: float
    text: str
    is_highlighted: bool
    comments: List[CommentOut] = []


# ---------- Action Items ----------

class ActionItemCreate(BaseModel):
    """Payload to manually add a new task to a meeting."""
    text: str = Field(..., min_length=1)
    assignee: Optional[str] = None
    due_date: Optional[str] = None


class ActionItemUpdate(BaseModel):
    """Payload to edit task text, assignee, due date, or toggle completion."""
    text: Optional[str] = None
    assignee: Optional[str] = None
    due_date: Optional[str] = None
    is_completed: Optional[bool] = None


class ActionItemOut(BaseModel):
    """Serialized action item returned in meeting details and task endpoints."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    text: str
    assignee: Optional[str] = None
    due_date: Optional[str] = None
    is_completed: bool
    created_at: datetime


# ---------- Chapters & Meetings ----------

class ChapterOut(BaseModel):
    """One outline/chapter entry shown in the AI Summary panel."""
    title: str
    start_time: float
    summary: str


class MeetingCreate(BaseModel):
    """
    Payload for creating a meeting via form or pasted transcript text.
    If `transcript_text` is provided, parser.py splits it into segments and
    ai_engine.py generates the summary, TF-IDF tags, chapters, and action items.
    """
    title: str = Field(..., min_length=1, max_length=255)
    meeting_date: Optional[datetime] = None
    participants: List[str] = []
    transcript_text: str = ""
    run_ai: bool = True


class MeetingUpdate(BaseModel):
    """Payload for editing meeting metadata (title, participants, summary, or tags)."""
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    participants: Optional[List[str]] = None
    summary: Optional[str] = None
    tags: Optional[List[str]] = None


class MeetingListOut(BaseModel):
    """Lightweight meeting summary used on the Library / Dashboard view."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    meeting_date: datetime
    duration_seconds: int
    participants: List[str]
    summary: str
    tags: List[str]
    action_item_count: int
    segment_count: int


class MeetingDetailOut(BaseModel):
    """Full meeting payload used on the Meeting Detail view."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    meeting_date: datetime
    duration_seconds: int
    participants: List[str]
    summary: str
    tags: List[str]
    chapters: List[ChapterOut]
    audio_url: str
    created_at: datetime
    segments: List[SegmentOut] = []
    action_items: List[ActionItemOut] = []


# ---------- Global Search ----------

class GlobalSearchHit(BaseModel):
    """Single transcript match returned by cross-meeting global search."""
    meeting_id: int
    meeting_title: str
    meeting_date: datetime
    segment_id: int
    speaker: str
    start_time: float
    text: str
