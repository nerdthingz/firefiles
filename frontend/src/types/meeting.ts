/**
 * types/meeting.ts — TypeScript interfaces mirroring backend/schemas.py.
 *
 * Connects to:
 * - lib/api.ts (all API calls return these typed objects)
 * - Components across dashboard & detail views
 */

export interface SegmentComment {
  id: number;
  segment_id: number;
  author: string;
  text: string;
  created_at: string;
}

export interface TranscriptSegment {
  id: number;
  meeting_id: number;
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
  is_highlighted: boolean;
  comments: SegmentComment[];
}

export interface ActionItem {
  id: number;
  meeting_id: number;
  text: string;
  assignee: string | null;
  due_date: string | null;
  is_completed: boolean;
  created_at: string;
}

export interface Chapter {
  title: string;
  start_time: number;
  summary: string;
}

export interface MeetingListItem {
  id: number;
  title: string;
  meeting_date: string;
  duration_seconds: number;
  participants: string[];
  summary: string;
  tags: string[];
  action_item_count: number;
  segment_count: number;
}

export interface MeetingDetail {
  id: number;
  title: string;
  meeting_date: string;
  duration_seconds: number;
  participants: string[];
  summary: string;
  tags: string[];
  chapters: Chapter[];
  audio_url: string;
  created_at: string;
  segments: TranscriptSegment[];
  action_items: ActionItem[];
}

export interface GlobalSearchHit {
  meeting_id: number;
  meeting_title: string;
  meeting_date: string;
  segment_id: number;
  speaker: string;
  start_time: number;
  text: string;
}
