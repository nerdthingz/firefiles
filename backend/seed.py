"""
seed.py — Creates a lightweight sample audio file and seeds 5 realistic meetings on first launch.

Connects to:
- models.py (populates `Meeting`, `TranscriptSegment`, `ActionItem`, and `SegmentComment`)
- main.py (called once during FastAPI startup if the SQLite database has 0 meetings)
"""

import math
import os
import struct
import wave
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from models import ActionItem, Meeting, SegmentComment, TranscriptSegment

STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
SAMPLE_WAV_PATH = os.path.join(STATIC_DIR, "sample_meeting.wav")


def ensure_sample_audio() -> str:
    """
    Generate a clean 12-second low-volume WAV audio file using Python's standard library
    so the media player plays real audio offline without external media dependencies.
    """
    os.makedirs(STATIC_DIR, exist_ok=True)
    if os.path.exists(SAMPLE_WAV_PATH):
        return SAMPLE_WAV_PATH

    sample_rate = 16000
    duration_seconds = 12
    total_frames = sample_rate * duration_seconds

    with wave.open(SAMPLE_WAV_PATH, "w") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)

        frames = bytearray()
        for i in range(total_frames):
            t = i / sample_rate
            # Gentle low-volume ambient chord (C4 + G4) with smooth fade envelope
            envelope = 0.5 * (1.0 - math.cos(2.0 * math.pi * (t % 4.0) / 4.0))
            sample = 900 * envelope * (
                0.6 * math.sin(2.0 * math.pi * 261.63 * t)
                + 0.4 * math.sin(2.0 * math.pi * 392.00 * t)
            )
            frames.extend(struct.pack("<h", int(sample)))

        wav_file.writeframes(bytes(frames))

    return SAMPLE_WAV_PATH


def seed_database(db: Session) -> None:
    """
    Populate SQLite with 5 realistic meetings if the database is empty.
    Safe to call on every server boot.
    """
    if db.query(Meeting).count() > 0:
        return

    now = datetime.now(timezone.utc)

    sample_meetings = [
        {
            "title": "Q4 Product Roadmap & API Latency Review",
            "days_ago": 0,
            "duration_seconds": 180,
            "participants": ["Sarah Chen", "Marcus Vance", "Priya Nair"],
            "summary": (
                "The team reviewed Q4 roadmap priorities and traced p95 API latency spikes to unindexed "
                "transcript search queries. Marcus will add SQLite/Postgres composite indexes by Friday, "
                "while Priya finalizes the interactive transcript player for the customer beta."
            ),
            "tags": ["Roadmap", "API Latency", "Database Index", "Customer Beta", "Transcript Player"],
            "chapters": [
                {"title": "API Latency & Search Bottlenecks", "start_time": 0.0, "summary": "Diagnosing slow transcript search queries."},
                {"title": "Q4 Customer Beta Scope", "start_time": 60.0, "summary": "Locking down export and transcript sync features."},
                {"title": "Release Timeline & Ownership", "start_time": 120.0, "summary": "Assigning tasks ahead of Friday's code freeze."},
            ],
            "segments": [
                ("Sarah Chen", 0.0, 18.0, "Welcome everyone. Let's start with our Q4 roadmap and look at yesterday's API latency alerts."),
                ("Marcus Vance", 18.0, 38.0, "I profiled the search endpoint. Full-text scans on large transcripts are pushing p95 latency past 800 milliseconds."),
                ("Priya Nair", 38.0, 60.0, "That matches what QA saw during load testing. Do we need Redis caching right now or is indexing enough?"),
                ("Marcus Vance", 60.0, 84.0, "Indexing will cut query time by 80 percent. I will add database indexes and deploy the migration by Friday."),
                ("Sarah Chen", 84.0, 108.0, "Great. Next up is the customer beta checklist. Priya, how is the interactive transcript player looking?"),
                ("Priya Nair", 108.0, 132.0, "Two-way timestamp seeking and match highlighting are working smoothly. I need to polish Markdown export before Monday."),
                ("Sarah Chen", 132.0, 156.0, "Let's also make sure onboarding docs cover VTT and JSON uploads. I will draft the release notes tomorrow."),
                ("Marcus Vance", 156.0, 180.0, "Sounds solid. I'll share staging benchmarks in Slack once the index migration is live."),
            ],
            "action_items": [
                ("Add database indexes on transcript search fields and deploy migration", "Marcus Vance", "By Friday", False),
                ("Polish Markdown and TXT export in the meeting detail view", "Priya Nair", "Next Monday", False),
                ("Draft Q4 beta release notes covering VTT and JSON uploads", "Sarah Chen", "Tomorrow", True),
            ],
            "comment": (0, "Sarah Chen", "Key bottleneck identified here — track p95 after Friday's index deploy."),
        },
        {
            "title": "Customer Discovery — Acme Corp Onboarding",
            "days_ago": 1,
            "duration_seconds": 140,
            "participants": ["Alex Rivera", "Elena Rostova"],
            "summary": (
                "Elena shared how Acme's 40-person sales team currently tracks post-call follow-ups in spreadsheets. "
                "Their top request is automated action-item assignment and simple Markdown exports for CRM pasting."
            ),
            "tags": ["Onboarding", "Sales Team", "Action Items", "CRM Workflow", "Discovery"],
            "chapters": [
                {"title": "Current Sales Call Workflow", "start_time": 0.0, "summary": "How Acme logs meeting notes today."},
                {"title": "Pain Points & Feature Requests", "start_time": 65.0, "summary": "Need for searchable transcripts and task tracking."},
            ],
            "segments": [
                ("Alex Rivera", 0.0, 22.0, "Thanks for joining, Elena. Walk me through how your account executives handle call notes right now."),
                ("Elena Rostova", 22.0, 46.0, "Honestly, everyone takes scattered docs notes and forgets half the follow-up tasks by the next morning."),
                ("Alex Rivera", 46.0, 68.0, "Got it. If summaries and action items were extracted automatically right after a call, what would help most?"),
                ("Elena Rostova", 68.0, 95.0, "Two things: filtering meetings by participant name and exporting clean bullet points straight into our CRM."),
                ("Alex Rivera", 95.0, 118.0, "We already support participant filters and Markdown export. I will send you a sandbox link by Thursday."),
                ("Elena Rostova", 118.0, 140.0, "Awesome, our sales ops lead will test it with five sample call transcripts next week."),
            ],
            "action_items": [
                ("Send sandbox workspace invite and sample VTT files to Elena", "Alex Rivera", "By Thursday", False),
                ("Coordinate 5-transcript pilot with Acme sales ops team", "Elena Rostova", "Next week", False),
            ],
            "comment": None,
        },
        {
            "title": "Design System & Dark Mode Sync",
            "days_ago": 2,
            "duration_seconds": 130,
            "participants": ["Priya Nair", "Jordan Lee", "Alex Rivera"],
            "summary": (
                "Jordan presented updated Fireflies-inspired split-pane spacing, purple active-line highlights, "
                "and high-contrast dark mode tokens. The team agreed to keep the persistent left sidebar slim at 224px."
            ),
            "tags": ["Design System", "Dark Mode", "UI Tokens", "Accessibility", "Split Pane"],
            "chapters": [
                {"title": "Split-Pane & Typography Polish", "start_time": 0.0, "summary": "Balancing summary vs transcript widths."},
                {"title": "Dark Mode Contrast Review", "start_time": 65.0, "summary": "Finalizing slate surfaces and purple accents."},
            ],
            "segments": [
                ("Jordan Lee", 0.0, 24.0, "I updated the split-pane layout so the AI summary sits on the left and the interactive transcript sits on the right."),
                ("Priya Nair", 24.0, 48.0, "The active transcript line highlight looks crisp. Can we make sure the seek bar stays pinned at the bottom?"),
                ("Jordan Lee", 48.0, 72.0, "Yes, pinning the media player bar keeps timestamps reachable even when scrolling a 40-minute call."),
                ("Alex Rivera", 72.0, 100.0, "How did dark mode contrast tests turn out on the action-item checkboxes and search mark highlights?"),
                ("Jordan Lee", 100.0, 130.0, "All badges pass WCAG AA contrast. I will share the final Tailwind color tokens with engineering today."),
            ],
            "action_items": [
                ("Share finalized light/dark Tailwind CSS variables in Figma", "Jordan Lee", "Today", True),
                ("Pin audio seek bar to bottom of Meeting Detail layout", "Priya Nair", "Tomorrow", False),
            ],
            "comment": None,
        },
        {
            "title": "Weekly Engineering Sprint Standup",
            "days_ago": 4,
            "duration_seconds": 110,
            "participants": ["Marcus Vance", "Sarah Chen", "Dev Patel"],
            "summary": (
                "Backend CRUD routes and SQLite cascading deletes are complete. Dev is finishing regex parsers "
                "for WebVTT and JSON uploads, and the team scheduled an integration smoke test for Wednesday."
            ),
            "tags": ["Sprint Standup", "SQLite", "WebVTT Parser", "FastAPI", "Testing"],
            "chapters": [
                {"title": "Backend API Progress", "start_time": 0.0, "summary": "FastAPI CRUD and SQLite schema complete."},
                {"title": "Parser & Integration Plan", "start_time": 55.0, "summary": "VTT upload edge cases and Wednesday smoke test."},
            ],
            "segments": [
                ("Sarah Chen", 0.0, 20.0, "Morning team! Quick round-robin on sprint blockers before our Wednesday demo prep."),
                ("Marcus Vance", 20.0, 45.0, "SQLite models and FastAPI CRUD endpoints are merged. Deleting a meeting cascades cleanly to segments and tasks."),
                ("Dev Patel", 45.0, 78.0, "I finished regex parsing for bracketed timestamps and WebVTT files. Adding unit checks for malformed JSON today."),
                ("Sarah Chen", 78.0, 110.0, "Nice work. Let's schedule a 20-minute integration smoke test tomorrow afternoon."),
            ],
            "action_items": [
                ("Add edge-case validation for malformed JSON transcript uploads", "Dev Patel", "Today", False),
                ("Schedule 20-minute frontend-backend smoke test", "Sarah Chen", "Tomorrow", True),
            ],
            "comment": None,
        },
        {
            "title": "Security Audit & SOC2 Readiness Check",
            "days_ago": 6,
            "duration_seconds": 120,
            "participants": ["Dev Patel", "Elena Rostova"],
            "summary": (
                "Reviewed upload file-size limits, CORS rules for the Next.js frontend, and data retention defaults "
                "ahead of SOC2 readiness review. Dev will enforce strict MIME/extension checks on transcript uploads."
            ),
            "tags": ["Security", "SOC2", "CORS", "Upload Validation", "Compliance"],
            "chapters": [
                {"title": "Upload & CORS Hardening", "start_time": 0.0, "summary": "Validating file extensions and origins."},
                {"title": "Retention & Next Steps", "start_time": 60.0, "summary": "Documenting audit checklist items."},
            ],
            "segments": [
                ("Elena Rostova", 0.0, 30.0, "Before enterprise pilots begin, let's verify our file upload validation and CORS configuration."),
                ("Dev Patel", 30.0, 62.0, "Only txt, vtt, and json files are accepted, and CORS is locked to our configured frontend origin."),
                ("Elena Rostova", 62.0, 92.0, "Great. Let's also cap uploaded transcript files at 5 megabytes and log deletion timestamps cleanly."),
                ("Dev Patel", 92.0, 120.0, "Will do — I will update the upload endpoint and send the compliance summary by Friday."),
            ],
            "action_items": [
                ("Enforce 5MB upload limit on transcript file endpoint", "Dev Patel", "By Friday", False),
                ("Review SOC2 data retention checklist with legal", "Elena Rostova", "Next week", False),
            ],
            "comment": None,
        },
    ]

    for item in sample_meetings:
        meeting = Meeting(
            title=item["title"],
            meeting_date=now - timedelta(days=item["days_ago"], hours=2),
            duration_seconds=item["duration_seconds"],
            participants=item["participants"],
            summary=item["summary"],
            tags=item["tags"],
            chapters=item["chapters"],
            audio_url="/static/sample_meeting.wav",
        )
        db.add(meeting)
        db.flush()  # Assigns `meeting.id` before adding child rows

        created_segments = []
        for idx, (speaker, start, end, text) in enumerate(item["segments"]):
            seg = TranscriptSegment(
                meeting_id=meeting.id,
                speaker=speaker,
                start_time=start,
                end_time=end,
                text=text,
                is_highlighted=(item["comment"] is not None and item["comment"][0] == idx),
            )
            db.add(seg)
            created_segments.append(seg)

        db.flush()

        if item["comment"] is not None:
            seg_idx, author, comment_text = item["comment"]
            db.add(SegmentComment(
                segment_id=created_segments[seg_idx].id,
                author=author,
                text=comment_text,
            ))

        for task_text, assignee, due_date, completed in item["action_items"]:
            db.add(ActionItem(
                meeting_id=meeting.id,
                text=task_text,
                assignee=assignee,
                due_date=due_date,
                is_completed=completed,
            ))

    db.commit()
