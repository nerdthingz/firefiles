"""
models.py — SQLAlchemy ORM table definitions for meetings, transcripts, action items, and comments.

Connects to:
- database.py (inherits from `Base`)
- schemas.py (Pydantic schemas mirror these fields for JSON responses)
- main.py & seed.py (read and write these tables via SQLAlchemy sessions)
"""

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship

from database import Base


def _utc_now():
    """Return the current UTC timestamp for default `created_at` and `meeting_date` columns."""
    return datetime.now(timezone.utc)


class Meeting(Base):
    """
    Represents a single recorded meeting in the Fireflies library.
    Stores metadata, AI summary, TF-IDF extracted tags, topic chapters,
    and links to child transcript segments and action items.
    """

    __tablename__ = "meetings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False, index=True)
    meeting_date = Column(DateTime(timezone=True), default=_utc_now, nullable=False)
    duration_seconds = Column(Integer, default=0, nullable=False)
    participants = Column(JSON, default=list, nullable=False)  # e.g. ["Alice", "Bob"]
    summary = Column(Text, default="", nullable=False)
    tags = Column(JSON, default=list, nullable=False)          # TF-IDF keywords, e.g. ["roadmap", "api"]
    chapters = Column(JSON, default=list, nullable=False)      # [{"title": ..., "start_time": ..., "summary": ...}]
    audio_url = Column(String(500), default="/static/sample_meeting.wav", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    # Cascade delete ensures removing a meeting also removes its transcript lines and action items
    segments = relationship(
        "TranscriptSegment",
        back_populates="meeting",
        cascade="all, delete-orphan",
        order_by="TranscriptSegment.start_time",
    )
    action_items = relationship(
        "ActionItem",
        back_populates="meeting",
        cascade="all, delete-orphan",
        order_by="ActionItem.id",
    )

    @property
    def action_item_count(self) -> int:
        """Used by MeetingListOut schema to show task counts on dashboard cards."""
        return len(self.action_items)

    @property
    def segment_count(self) -> int:
        """Used by MeetingListOut schema to show transcript line counts."""
        return len(self.segments)


class TranscriptSegment(Base):
    """
    Represents one spoken line in a meeting transcript.
    `start_time` and `end_time` (in seconds) power two-way sync with the media player.
    """

    __tablename__ = "transcript_segments"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True)
    speaker = Column(String(100), nullable=False, default="Speaker")
    start_time = Column(Float, nullable=False, default=0.0)
    end_time = Column(Float, nullable=False, default=5.0)
    text = Column(Text, nullable=False)
    is_highlighted = Column(Boolean, default=False, nullable=False)

    meeting = relationship("Meeting", back_populates="segments")
    comments = relationship(
        "SegmentComment",
        back_populates="segment",
        cascade="all, delete-orphan",
        order_by="SegmentComment.id",
    )


class ActionItem(Base):
    """
    Represents a follow-up task extracted from or manually added to a meeting.
    Users can create, edit, complete, or delete these in the AI Summary panel.
    """

    __tablename__ = "action_items"

    id = Column(Integer, primary_key=True, index=True)
    meeting_id = Column(Integer, ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True)
    text = Column(Text, nullable=False)
    assignee = Column(String(100), nullable=True)
    due_date = Column(String(50), nullable=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    meeting = relationship("Meeting", back_populates="action_items")


class SegmentComment(Base):
    """
    Represents an inline note/comment attached to a specific transcript line (bonus feature).
    """

    __tablename__ = "segment_comments"

    id = Column(Integer, primary_key=True, index=True)
    segment_id = Column(Integer, ForeignKey("transcript_segments.id", ondelete="CASCADE"), nullable=False, index=True)
    author = Column(String(100), default="Alex Rivera", nullable=False)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    segment = relationship("TranscriptSegment", back_populates="comments")
