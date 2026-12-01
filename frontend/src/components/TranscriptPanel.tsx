"use client";

/**
 * TranscriptPanel.tsx — Right split-pane panel displaying interactive speaker-labeled transcript.
 *
 * Features:
 * - Two-way sync with AudioPlayerBar (click line to seek; playing highlights & scrolls active line)
 * - In-transcript search with <mark> highlights + Prev/Next match navigation
 * - Speaker filter pills + Highlighted-only toggle
 * - Segment highlight stars & inline comments persisted in SQLite
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  MessageSquarePlus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { addSegmentComment, deleteSegmentComment, updateSegment } from "@/lib/api";
import { formatTimestamp, getInitials, getSpeakerColorClass } from "@/lib/format";
import type { TranscriptSegment } from "@/types/meeting";
import { useToast } from "./ToastProvider";

interface TranscriptPanelProps {
  segments: TranscriptSegment[];
  currentTime: number;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  onSegmentsChange: (segments: TranscriptSegment[]) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(text: string, query: string) {
  if (!query.trim()) return text;
  const regex = new RegExp(`(${escapeRegExp(query.trim())})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === query.trim().toLowerCase() ? (
      <mark
        key={idx}
        className="rounded bg-amber-200 px-0.5 text-slate-900 dark:bg-amber-400/80 dark:text-slate-950"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function TranscriptPanel({
  segments,
  currentTime,
  isPlaying,
  onSeek,
  onSegmentsChange,
}: TranscriptPanelProps) {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [matchCursor, setMatchCursor] = useState(0);
  const [speakerFilter, setSpeakerFilter] = useState<string>("ALL");
  const [highlightedOnly, setHighlightedOnly] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  // Comment composer state per segment
  const [commentOpenFor, setCommentOpenFor] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");

  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const speakers = useMemo(() => {
    const unique = Array.from(new Set(segments.map((s) => s.speaker)));
    return unique;
  }, [segments]);

  const filteredSegments = useMemo(() => {
    return segments.filter((seg) => {
      if (speakerFilter !== "ALL" && seg.speaker !== speakerFilter) return false;
      if (highlightedOnly && !seg.is_highlighted) return false;
      return true;
    });
  }, [segments, speakerFilter, highlightedOnly]);

  // IDs of segments matching the in-transcript search query
  const matchingIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return filteredSegments
      .filter((s) => s.text.toLowerCase().includes(q) || s.speaker.toLowerCase().includes(q))
      .map((s) => s.id);
  }, [filteredSegments, searchQuery]);

  // Determine which segment corresponds to the player's currentTime
  const activeSegmentId = useMemo(() => {
    if (segments.length === 0) return null;
    const found = segments.find(
      (seg) => currentTime >= seg.start_time && currentTime < seg.end_time
    );
    if (found) return found.id;
    const last = segments[segments.length - 1];
    if (currentTime >= last.start_time) return last.id;
    return segments[0].id;
  }, [segments, currentTime]);

  // Smoothly auto-scroll to active line while playing
  useEffect(() => {
    if (!autoScroll || !isPlaying || activeSegmentId === null) return;
    const el = rowRefs.current[activeSegmentId];
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeSegmentId, isPlaying, autoScroll]);

  // Reset search cursor when query changes
  useEffect(() => {
    setMatchCursor(0);
  }, [searchQuery]);

  const jumpToMatch = (nextIdx: number) => {
    if (matchingIds.length === 0) return;
    const wrapped = (nextIdx + matchingIds.length) % matchingIds.length;
    setMatchCursor(wrapped);
    const targetId = matchingIds[wrapped];
    const seg = segments.find((s) => s.id === targetId);
    if (seg) {
      rowRefs.current[targetId]?.scrollIntoView({ behavior: "smooth", block: "center" });
      onSeek(seg.start_time);
    }
  };

  const handleToggleHighlight = async (e: React.MouseEvent, seg: TranscriptSegment) => {
    e.stopPropagation();
    try {
      const updated = await updateSegment(seg.id, { is_highlighted: !seg.is_highlighted });
      onSegmentsChange(segments.map((s) => (s.id === seg.id ? updated : s)));
      showToast(updated.is_highlighted ? "Segment highlighted" : "Highlight removed", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update highlight", "error");
    }
  };

  const handleAddComment = async (e: React.FormEvent, seg: TranscriptSegment) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const comment = await addSegmentComment(seg.id, {
        author: "Alex Rivera",
        text: commentText.trim(),
      });
      onSegmentsChange(
        segments.map((s) =>
          s.id === seg.id ? { ...s, comments: [...s.comments, comment] } : s
        )
      );
      setCommentText("");
      setCommentOpenFor(null);
      showToast("Note added to transcript line");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add note", "error");
    }
  };

  const handleDeleteComment = async (
    e: React.MouseEvent,
    segmentId: number,
    commentId: number
  ) => {
    e.stopPropagation();
    try {
      await deleteSegmentComment(commentId);
      onSegmentsChange(
        segments.map((s) =>
          s.id === segmentId
            ? { ...s, comments: s.comments.filter((c) => c.id !== commentId) }
            : s
        )
      );
      showToast("Comment removed", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove comment", "error");
    }
  };

  return (
    <section className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#171923]">
      {/* Transcript Header & In-Transcript Search */}
      <div className="no-print border-b border-slate-200 p-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100">
              Interactive Transcript
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any line to seek playback · {segments.length} segments
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-fireflies-600"
            />
            Auto-scroll
          </label>
        </div>

        {/* Search input with Prev/Next match jumper */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search within transcript..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm outline-none transition focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <span>
                {matchingIds.length === 0
                  ? "0 matches"
                  : `${matchCursor + 1} / ${matchingIds.length}`}
              </span>
              <button
                type="button"
                disabled={matchingIds.length === 0}
                onClick={() => jumpToMatch(matchCursor - 1)}
                className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-40 dark:hover:bg-slate-800"
                title="Previous match"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={matchingIds.length === 0}
                onClick={() => jumpToMatch(matchCursor + 1)}
                className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-40 dark:hover:bg-slate-800"
                title="Next match"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Speaker & Highlight Filter Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeakerFilter("ALL")}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
              speakerFilter === "ALL"
                ? "bg-fireflies-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            All Speakers
          </button>
          {speakers.map((spk) => (
            <button
              key={spk}
              type="button"
              onClick={() => setSpeakerFilter(speakerFilter === spk ? "ALL" : spk)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                speakerFilter === spk
                  ? "bg-fireflies-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {spk}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setHighlightedOnly((h) => !h)}
            className={`ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
              highlightedOnly
                ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            <Star className="h-3 w-3" />
            Starred
          </button>
        </div>
      </div>

      {/* Scrollable Transcript Lines */}
      <div className="custom-scrollbar max-h-[62vh] flex-1 space-y-2 overflow-y-auto p-4">
        {filteredSegments.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No transcript lines match the current filter.
          </p>
        ) : (
          filteredSegments.map((seg) => {
            const isActive = seg.id === activeSegmentId;
            const isFocusedMatch = matchingIds[matchCursor] === seg.id;

            return (
              <div
                key={seg.id}
                ref={(el) => {
                  rowRefs.current[seg.id] = el;
                }}
                onClick={() => onSeek(seg.start_time)}
                className={`group cursor-pointer rounded-xl border p-3.5 transition ${
                  isActive
                    ? "border-fireflies-500 bg-fireflies-50/80 shadow-sm dark:border-fireflies-500 dark:bg-fireflies-500/15"
                    : isFocusedMatch
                    ? "border-amber-400 bg-amber-50/70 dark:border-amber-500/60 dark:bg-amber-500/10"
                    : seg.is_highlighted
                    ? "border-amber-200 bg-amber-50/40 hover:border-amber-300 dark:border-amber-700/40 dark:bg-amber-950/20"
                    : "border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-800 dark:hover:bg-slate-900/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Speaker Avatar */}
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${getSpeakerColorClass(
                      seg.speaker
                    )}`}
                  >
                    {getInitials(seg.speaker)}
                  </span>

                  <div className="min-w-0 flex-1">
                    {/* Speaker Name + Clickable Timestamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {seg.speaker}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {formatTimestamp(seg.start_time)}
                        </span>
                        {isActive && isPlaying && (
                          <span className="rounded-full bg-fireflies-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Playing
                          </span>
                        )}
                      </div>

                      {/* Star Highlight & Comment Buttons */}
                      <div className="no-print flex items-center gap-1 opacity-75 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => handleToggleHighlight(e, seg)}
                          title={seg.is_highlighted ? "Remove highlight" : "Highlight segment"}
                          className={`rounded-lg p-1 transition ${
                            seg.is_highlighted
                              ? "text-amber-500"
                              : "text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
                          }`}
                        >
                          <Star
                            className="h-4 w-4"
                            fill={seg.is_highlighted ? "currentColor" : "none"}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCommentOpenFor(commentOpenFor === seg.id ? null : seg.id);
                          }}
                          title="Add comment"
                          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-fireflies-600 dark:hover:bg-slate-800"
                        >
                          <MessageSquarePlus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Transcript Line Text */}
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {renderHighlightedText(seg.text, searchQuery)}
                    </p>

                    {/* Existing Comments */}
                    {seg.comments.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-l-2 border-fireflies-300 pl-3 dark:border-fireflies-600">
                        {seg.comments.map((comment) => (
                          <div
                            key={comment.id}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-start justify-between gap-2 rounded-lg bg-slate-100/80 px-2.5 py-1.5 text-xs dark:bg-slate-800/80"
                          >
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {comment.author}:{" "}
                              </span>
                              <span className="text-slate-600 dark:text-slate-300">
                                {comment.text}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteComment(e, seg.id, comment.id)}
                              className="no-print text-slate-400 hover:text-rose-500"
                              title="Delete comment"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Inline Comment Input */}
                    {commentOpenFor === seg.id && (
                      <form
                        onSubmit={(e) => handleAddComment(e, seg)}
                        onClick={(e) => e.stopPropagation()}
                        className="no-print mt-2.5 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Write a note on this moment..."
                          autoFocus
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-fireflies-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-fireflies-700"
                        >
                          Post
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
