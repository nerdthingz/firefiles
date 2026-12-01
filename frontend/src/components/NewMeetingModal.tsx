"use client";

/**
 * NewMeetingModal.tsx — Modal for creating a meeting via file upload (.txt/.vtt/.json)
 * or pasting a transcript / filling a blank meeting form.
 */

import React, { useState } from "react";
import { FileText, Sparkles, Upload, X } from "lucide-react";
import { createMeeting, uploadMeetingFile } from "@/lib/api";
import type { MeetingDetail } from "@/types/meeting";
import { useToast } from "./ToastProvider";

interface NewMeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (meeting: MeetingDetail) => void;
}

const SAMPLE_PASTE_TEXT = `[00:00:05] Alex Rivera: Let's review our Q1 onboarding metrics and transcript search feedback.
[00:00:18] Sarah Chen: Customer activation rose 18 percent after adding speaker labels and clickable timestamps.
[00:00:34] Alex Rivera: Awesome. I will update the onboarding email sequence by Friday.
[00:00:48] Sarah Chen: I will prepare the customer case study slide deck next week.`;

export function NewMeetingModal({ isOpen, onClose, onCreated }: NewMeetingModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<"upload" | "paste">("upload");
  const [title, setTitle] = useState("");
  const [participants, setParticipants] = useState("");
  const [transcriptText, setTranscriptText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [runAi, setRunAi] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setTitle("");
    setParticipants("");
    setTranscriptText("");
    setSelectedFile(null);
    setSubmitting(false);
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file && !title.trim()) {
      // Auto-suggest a readable meeting title from the uploaded filename
      const cleaned = file.name.replace(/\.(txt|vtt|json)$/i, "").replace(/[_-]+/g, " ");
      setTitle(cleaned.replace(/\b\w/g, (c) => c.toUpperCase()));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("Please enter a meeting title", "error");
      return;
    }

    setSubmitting(true);
    try {
      let created: MeetingDetail;

      if (tab === "upload") {
        if (!selectedFile) {
          showToast("Please choose a .txt, .vtt, or .json transcript file", "error");
          setSubmitting(false);
          return;
        }
        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("participants", participants.trim());
        formData.append("run_ai", String(runAi));
        formData.append("file", selectedFile);
        created = await uploadMeetingFile(formData);
      } else {
        created = await createMeeting({
          title: title.trim(),
          participants: participants
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean),
          transcript_text: transcriptText,
          run_ai: runAi,
        });
      }

      showToast("Meeting created with AI summary & TF-IDF tags");
      resetAndClose();
      onCreated(created);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to create meeting", "error");
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#171923]">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-fireflies-50 text-fireflies-600 dark:bg-fireflies-500/20 dark:text-fireflies-200">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Add Meeting to Workspace
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload a transcript file or paste notes to extract summary, tags & tasks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-slate-200 px-6 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`mr-6 flex items-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition ${
              tab === "upload"
                ? "border-fireflies-600 text-fireflies-600 dark:text-fireflies-200"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload Transcript (.txt, .vtt, .json)
          </button>
          <button
            type="button"
            onClick={() => setTab("paste")}
            className={`flex items-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition ${
              tab === "paste"
                ? "border-fireflies-600 text-fireflies-600 dark:text-fireflies-200"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <FileText className="h-4 w-4" />
            Paste Text / Form
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Meeting Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Q1 Product Launch Readiness Sync"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-fireflies-500"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Participants (optional, comma-separated)
            </label>
            <input
              type="text"
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder="Auto-detected from transcript, or e.g., Alice, Bob"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-fireflies-500"
            />
          </div>

          {tab === "upload" ? (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Transcript File *
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition hover:border-fireflies-500 hover:bg-fireflies-50/40 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-fireflies-500">
                <Upload className="mb-2 h-7 w-7 text-fireflies-500" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {selectedFile ? selectedFile.name : "Click to select .txt, .vtt, or .json file"}
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Supports timestamped lines like [00:01:23] Alice: text, WebVTT, or JSON
                </span>
                <input
                  type="file"
                  accept=".txt,.vtt,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Transcript Text (optional for blank meeting)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!title.trim()) setTitle("Q1 Onboarding Review");
                    setTranscriptText(SAMPLE_PASTE_TEXT);
                  }}
                  className="text-xs font-medium text-fireflies-600 hover:underline dark:text-fireflies-200"
                >
                  Load sample text
                </button>
              </div>
              <textarea
                rows={6}
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                placeholder={"[00:00:05] Alice: Let's review the roadmap...\n[00:00:18] Bob: I will deploy the update by Friday."}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-mono outline-none transition focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}

          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={runAi}
              onChange={(e) => setRunAi(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-fireflies-600 focus:ring-fireflies-500"
            />
            Auto-generate AI summary, TF-IDF topic tags, chapters, and action items
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-fireflies-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-fireflies-700 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {submitting ? "Processing..." : "Create Meeting"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
