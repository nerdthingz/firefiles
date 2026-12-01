/**
 * lib/api.ts — Typed REST client connecting Next.js to the FastAPI backend.
 *
 * Connects to:
 * - backend/main.py (all endpoints under NEXT_PUBLIC_API_URL, defaulting to http://127.0.0.1:8000)
 */

import type {
  ActionItem,
  GlobalSearchHit,
  MeetingDetail,
  MeetingListItem,
  SegmentComment,
  TranscriptSegment,
} from "@/types/meeting";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) message = String(errBody.detail);
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export interface MeetingQueryFilters {
  q?: string;
  participant?: string;
  tag?: string;
  date_from?: string;
  date_to?: string;
  sort?: "newest" | "oldest";
}

/** Fetch the filtered meetings list for the library dashboard. */
export function fetchMeetings(filters: MeetingQueryFilters = {}): Promise<MeetingListItem[]> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.participant) params.set("participant", filters.participant);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  if (filters.sort) params.set("sort", filters.sort);
  const query = params.toString();
  return apiFetch<MeetingListItem[]>(`/meetings${query ? `?${query}` : ""}`);
}

/** Fetch full meeting details (transcript, summary, chapters, action items). */
export function fetchMeetingDetail(id: string | number): Promise<MeetingDetail> {
  return apiFetch<MeetingDetail>(`/meetings/${id}`);
}

/** Create a meeting from pasted transcript text or form metadata. */
export function createMeeting(payload: {
  title: string;
  participants: string[];
  transcript_text: string;
  meeting_date?: string;
  run_ai?: boolean;
}): Promise<MeetingDetail> {
  return apiFetch<MeetingDetail>("/meetings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Upload a .txt, .vtt, or .json transcript file via multipart FormData. */
export function uploadMeetingFile(formData: FormData): Promise<MeetingDetail> {
  return apiFetch<MeetingDetail>("/meetings/upload", {
    method: "POST",
    body: formData,
  });
}

/** Update meeting title, participants, summary, or tags. */
export function updateMeeting(
  id: number,
  payload: { title?: string; participants?: string[]; summary?: string; tags?: string[] }
): Promise<MeetingDetail> {
  return apiFetch<MeetingDetail>(`/meetings/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Permanently delete a meeting and all its child records. */
export function deleteMeeting(id: number): Promise<{ deleted: boolean; id: number }> {
  return apiFetch(`/meetings/${id}`, { method: "DELETE" });
}

/** Re-run AI summary, TF-IDF tags, and chapters on an existing meeting. */
export function regenerateAiNotes(id: number): Promise<MeetingDetail> {
  return apiFetch<MeetingDetail>(`/meetings/${id}/regenerate-ai`, { method: "POST" });
}

/** Add a new action item to a meeting. */
export function createActionItem(
  meetingId: number,
  payload: { text: string; assignee?: string; due_date?: string }
): Promise<ActionItem> {
  return apiFetch<ActionItem>(`/meetings/${meetingId}/action-items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Edit an action item or toggle its completion checkbox. */
export function updateActionItem(
  itemId: number,
  payload: { text?: string; assignee?: string; due_date?: string; is_completed?: boolean }
): Promise<ActionItem> {
  return apiFetch<ActionItem>(`/action-items/${itemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Delete an action item. */
export function deleteActionItem(itemId: number): Promise<{ deleted: boolean; id: number }> {
  return apiFetch(`/action-items/${itemId}`, { method: "DELETE" });
}

/** Toggle highlight flag or edit text on a transcript segment. */
export function updateSegment(
  segmentId: number,
  payload: { is_highlighted?: boolean; text?: string; speaker?: string }
): Promise<TranscriptSegment> {
  return apiFetch<TranscriptSegment>(`/segments/${segmentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Attach an inline comment to a transcript line. */
export function addSegmentComment(
  segmentId: number,
  payload: { author: string; text: string }
): Promise<SegmentComment> {
  return apiFetch<SegmentComment>(`/segments/${segmentId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Delete an inline segment comment. */
export function deleteSegmentComment(commentId: number): Promise<{ deleted: boolean; id: number }> {
  return apiFetch(`/comments/${commentId}`, { method: "DELETE" });
}

/** Global search across all transcript lines from all meetings. */
export function searchGlobalTranscripts(query: string): Promise<GlobalSearchHit[]> {
  return apiFetch<GlobalSearchHit[]>(`/search?q=${encodeURIComponent(query)}`);
}

/** Build the direct download URL for Markdown or TXT export. */
export function getExportUrl(meetingId: number, format: "md" | "txt"): string {
  return `${API_BASE_URL}/meetings/${meetingId}/export?format=${format}`;
}
