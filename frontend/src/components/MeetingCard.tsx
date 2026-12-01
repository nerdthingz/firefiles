"use client";

/**
 * MeetingCard.tsx — Fireflies-inspired meeting row card on the library dashboard.
 * Shows title, date, duration, participants, AI summary preview, TF-IDF tags, and edit/delete actions.
 */

import React from "react";
import Link from "next/link";
import { Calendar, CheckSquare, Clock, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import {
  formatDurationLabel,
  formatMeetingDate,
  getInitials,
  getSpeakerColorClass,
} from "@/lib/format";
import type { MeetingListItem } from "@/types/meeting";

interface MeetingCardProps {
  meeting: MeetingListItem;
  activeTag: string;
  onSelectTag: (tag: string) => void;
  onEdit: (meeting: MeetingListItem) => void;
  onDelete: (meeting: MeetingListItem) => void;
}

export function MeetingCard({
  meeting,
  activeTag,
  onSelectTag,
  onEdit,
  onDelete,
}: MeetingCardProps) {
  return (
    <div className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:border-fireflies-200 hover:shadow-md dark:border-slate-800 dark:bg-[#171923] dark:hover:border-fireflies-500/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/meetings/${meeting.id}`}
              className="truncate text-base font-semibold text-slate-900 transition hover:text-fireflies-600 dark:text-white dark:hover:text-fireflies-200"
            >
              {meeting.title}
            </Link>
          </div>

          {/* Metadata line */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              {formatMeetingDate(meeting.meeting_date)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatDurationLabel(meeting.duration_seconds)}
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3.5 w-3.5 text-fireflies-500" />
              {meeting.action_item_count} tasks
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquareText className="h-3.5 w-3.5 text-slate-400" />
              {meeting.segment_count} lines
            </span>
          </div>

          {/* Summary preview */}
          <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {meeting.summary}
          </p>

          {/* Participants + Topic tags */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <div className="flex -space-x-1.5 mr-1">
              {meeting.participants.slice(0, 4).map((person) => (
                <span
                  key={person}
                  title={person}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold ${getSpeakerColorClass(
                    person
                  )}`}
                >
                  {getInitials(person)}
                </span>
              ))}
            </div>
            <span className="mr-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              {meeting.participants.join(", ")}
            </span>

            {meeting.tags.slice(0, 4).map((tag) => {
              const selected = activeTag.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(selected ? "" : tag)}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                    selected
                      ? "bg-fireflies-600 text-white"
                      : "bg-fireflies-50 text-fireflies-700 hover:bg-fireflies-100 dark:bg-fireflies-500/15 dark:text-fireflies-200 dark:hover:bg-fireflies-500/25"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:opacity-80 sm:group-hover:opacity-100">
          <Link
            href={`/meetings/${meeting.id}`}
            className="rounded-xl bg-fireflies-50 px-3.5 py-1.5 text-xs font-semibold text-fireflies-700 transition hover:bg-fireflies-100 dark:bg-fireflies-500/15 dark:text-fireflies-200 dark:hover:bg-fireflies-500/25"
          >
            Open Notes
          </Link>
          <button
            type="button"
            onClick={() => onEdit(meeting)}
            title="Edit meeting metadata"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(meeting)}
            title="Delete meeting"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
