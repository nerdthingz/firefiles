# Fireflies.ai Clone — Meeting Notes & Transcription Platform

A fullstack post-meeting workspace inspired by **Fireflies.ai**, built with **Next.js (TypeScript)**, **FastAPI (Python)**, and **SQLite**.

---

## Project Structure

```text
scaler/
├── backend/              # FastAPI + SQLite + TF-IDF / optional T5 AI engine
│   ├── main.py           # REST API routes, CORS, static WAV mount, lifespan startup
│   ├── database.py       # SQLite engine, PRAGMA foreign_keys=ON, get_db() session helper
│   ├── models.py         # SQLAlchemy ORM tables (Meeting, TranscriptSegment, ActionItem, SegmentComment)
│   ├── schemas.py        # Pydantic request/response contracts (*Create, *Update, *Out)
│   ├── parser.py         # Regex parsers for .txt, .vtt, and .json transcripts
│   ├── ai_engine.py      # TF-IDF summaries, topic tags, action items, chapters (+ optional t5-small)
│   ├── seed.py           # Generates sample WAV audio & seeds 5 starter meetings on first boot
│   └── requirements.txt
├── frontend/             # Next.js App Router + TypeScript + Tailwind CSS
│   └── src/
│       ├── app/          # Library (/), Meeting Detail (/meetings/[id]), Coming Soon (/coming-soon)
│       ├── components/   # AppShell, SummaryPanel, TranscriptPanel, AudioPlayerBar, Modals
│       ├── lib/          # Typed REST API client (api.ts) & timestamp/speaker formatters
│       └── types/        # TypeScript interfaces mirroring backend/schemas.py
└── examples/             # Ready-to-upload sample transcripts (.txt, .vtt, .json) & sample WAV audio
```

---

## How the Workflow Connects End-to-End

```mermaid
flowchart LR
    UI["Next.js Frontend (Vercel / localhost:3000)"] -->|"JSON / FormData (api.ts)"| API["FastAPI Routes (main.py)"]
    API -->|"Validate input"| SCH["Pydantic Schemas (schemas.py)"]
    API -->|"Parse .txt / .vtt / .json"| PAR["Regex Parser (parser.py)"]
    PAR -->|"Structured segments"| AI["AI Engine (ai_engine.py)"]
    AI -->|"Summary, TF-IDF tags, tasks, chapters"| ORM["SQLAlchemy Models (models.py)"]
    ORM <-->|"Persist / Query"| DB["SQLite (backend/fireflies.db)"]
    API -->|"Static audio (/static/sample_meeting.wav)"| UI
```

1. **Startup (`backend/main.py` lifespan):** Creates SQLite tables (`Base.metadata.create_all`), generates `backend/static/sample_meeting.wav` via `seed.py`, and inserts 5 demo meetings only if the database is empty.
2. **Upload / Create Meeting:** Next.js sends pasted text (`POST /meetings`) or a file (`POST /meetings/upload`) → `parser.py` extracts `{ speaker, start_time, end_time, text }` using regex → `ai_engine.py` generates an extractive TF-IDF summary, TF-IDF keyword tags, regex-detected action items, and chapters → SQLite commits all parent/child rows atomically.
3. **Interactive Playback & Two-Way Sync:**
   - The Meeting Detail page (`frontend/src/app/meetings/[id]/page.tsx`) holds shared `currentTime` and `isPlaying` state.
   - Clicking a transcript line or chapter calls `handleSeek(start_time)`, moving both `currentTime` and the pinned `<audio loop>` player.
   - Playing/scrubbing advances `currentTime`, highlighting and auto-scrolling the active segment where `start_time <= currentTime < end_time`.
4. **Persistent CRUD:** Editing meeting metadata, adding/editing/toggling action items, starring lines, and posting comments call FastAPI `POST/PATCH/DELETE` routes that run `db.commit()` to SQLite.

---

## Error Handling & "Not Found" Behavior

| Scenario | Backend (`main.py` / `schemas.py`) | Frontend (`api.ts` / Pages) |
| :--- | :--- | :--- |
| **Missing meeting / task / segment / comment ID** | Returns `HTTP 404` (`HTTPException(status_code=404, detail="... not found")`) | `apiFetch()` throws an `Error` with `detail`; detail page renders `"Meeting not found"` with a link back to `/` |
| **Invalid request body** (e.g. empty title or comment) | Pydantic `Field(..., min_length=1)` rejects request automatically with `HTTP 422` | Form validation + error toast notification |
| **Bad / oversized upload** (non-`.txt/.vtt/.json`, > 5 MB, or empty file) | Returns `HTTP 400` with descriptive `detail` message | Displays error message in toast without closing modal |
| **Empty search or filter results** | `GET /meetings` and `GET /search` return `[]` | Renders clean empty-state UI with one-click filter reset |
| **Deleted meeting cleanup** | `PRAGMA foreign_keys=ON` + `cascade="all, delete-orphan"` deletes segments, tasks, and comments automatically | Card disappears immediately and shows confirmation toast |
| **T5 unavailable / low RAM** | `ai_engine.py` falls back cleanly to TF-IDF extractive summarization (`ENABLE_T5=false` default) | Notes and tags still generate instantaneously |

---

## Core & Bonus Features

- **Meetings Library:** Search title/summary/speaker, filter by participant, TF-IDF topic tag, and date range, plus recency sort (`Newest` / `Oldest`).
- **Meeting Detail View:** Split-pane AI Summary + Chapters + Action Items CRUD alongside Searchable Interactive Transcript (`<mark>` highlights + `Prev`/`Next` jump) and pinned seekable Media Player.
- **Bonus Features:** Cross-meeting Global Search bar, Light/Dark mode (Fireflies pink-purple & cosmic navy palette), Segment Star Highlights & Comments, `.md` / `.txt` / Print-to-PDF Export, and Coming Soon placeholders (Live Bot, Integrations, Team Sharing, Settings).

---

## Running Locally

### 1. Start the Backend (FastAPI + SQLite)
```powershell
cd backend
.venv\Scripts\uvicorn.exe main:app --reload --port 8000
```
*(Fresh setup: `python -m venv .venv`, activate it, `pip install -r requirements.txt`, then run `uvicorn main:app --reload --port 8000`.)*

Backend URL: **`http://127.0.0.1:8000`** | Swagger UI: **`http://127.0.0.1:8000/docs`**

### 2. Start the Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Frontend URL: **`http://localhost:3000`**

### 3. Test File Uploads
Upload any sample file from `examples/` via **New / Upload Meeting**:
- `examples/product_launch_sync.txt`
- `examples/customer_feedback.vtt`
- `examples/sprint_retro.json`

---

## Deployment Guide (GitHub → Render → Vercel)

1. **Push to GitHub** (`.gitignore` excludes `backend/.venv`, `frontend/node_modules`, `.next`, and local `fireflies.db`).
2. **Deploy Backend first on Render (Web Service, Free Tier):**
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - Copy your live Render URL (e.g. `https://fireflies-api.onrender.com`).
3. **Deploy Frontend on Vercel (Free Tier):**
   - **Root Directory:** `frontend`
   - **Environment Variable:** `NEXT_PUBLIC_API_URL=https://fireflies-api.onrender.com` (no trailing slash).
   - Deploy and copy your live Vercel URL (e.g. `https://fireflies-clone.vercel.app`).
4. **Connect CORS on Render:**
   - Go back to Render → Environment Variables → add `FRONTEND_ORIGIN=https://fireflies-clone.vercel.app` and save (Render auto-restarts).

### Optional Higher-Compute AI (`t5-small`)
By default, `ai_engine.py` uses **TF-IDF extractive summarization** so the backend fits easily within Render's free 512 MB RAM tier without PyTorch overhead.
On environments with **>= 2 GB RAM**, uncomment the `transformers` / `torch` CPU dependencies in `backend/requirements.txt` and set `ENABLE_T5=true` to generate abstractive summaries with **`t5-small`**.
