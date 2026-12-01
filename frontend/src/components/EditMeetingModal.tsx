"use client";

/**
 * EditMeetingModal.tsx — Modal for editing meeting title, participants, and topic tags.
 */

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { updateMeeting } from "@/lib/api";
import type { MeetingDetail } from "@/types/meeting";
import { useToast } from "./ToastProvider";

interface EditMeetingModalProps {
  isOpen: boolean;
  meetingId: number;
  initialTitle: string;
  initialParticipants: string[];
  initialTags: string[];
  onClose: () => void;
  onUpdated: (updated: MeetingDetail) => void;
}

export function EditMeetingModal({
  isOpen,
  meetingId,
  initialTitle,
  initialParticipants,
  initialTags,
  onClose,
  onUpdated,
}: EditMeetingModalProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState(initialTitle);
  const [participantsText, setParticipantsText] = useState(initialParticipants.join(", "));
  const [tagsText, setTagsText] = useState(initialTags.join(", "));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(initialTitle);
    setParticipantsText(initialParticipants.join(", "));
    setTagsText(initialTags.join(", "));
  }, [initialTitle, initialParticipants, initialTags, isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const updated = await updateMeeting(meetingId, {
        title: title.trim(),
        participants: participantsText
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean),
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      showToast("Meeting metadata saved");
      onUpdated(updated);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save changes", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#171923]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Edit Meeting Details
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Meeting Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Participants (comma-separated)
            </label>
            <input
              type="text"
              value={participantsText}
              onChange={(e) => setParticipantsText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Topics / Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-fireflies-600 px-4 py-2 text-sm font-semibold text-white hover:bg-fireflies-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
