"use client";

/**
 * meetings/[id]/page.tsx — Fireflies Meeting Detail View.
 * Combines the split-pane SummaryPanel (left), TranscriptPanel (right),
 * pinned AudioPlayerBar (bottom), metadata editing, AI regeneration, and MD/TXT/PDF export.
 */

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Download,
  Pencil,
  Printer,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { AudioPlayerBar } from "@/components/AudioPlayerBar";
import { EditMeetingModal } from "@/components/EditMeetingModal";
import { SummaryPanel } from "@/components/SummaryPanel";
import { useToast } from "@/components/ToastProvider";
import { TranscriptPanel } from "@/components/TranscriptPanel";
import {
  API_BASE_URL,
  deleteMeeting,
  fetchMeetingDetail,
  getExportUrl,
  regenerateAiNotes,
} from "@/lib/api";
import { formatDurationLabel, formatMeetingDate, getInitials, getSpeakerColorClass } from "@/lib/format";
import type { MeetingDetail } from "@/types/meeting";

function MeetingDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { showToast } = useToast();

  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  // Shared two-way sync state between AudioPlayerBar and TranscriptPanel
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [seekSignal, setSeekSignal] = useState(0);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const detail = await fetchMeetingDetail(params.id);
      setMeeting(detail);

      // Jump directly to timestamp if opened from Global Search (?t=seconds)
      const tParam = searchParams.get("t");
      if (tParam) {
        const parsed = Number(tParam);
        if (!Number.isNaN(parsed) && parsed >= 0) {
          setCurrentTime(parsed);
          setSeekSignal((s) => s + 1);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load meeting", "error");
    } finally {
      setLoading(false);
    }
  }, [params.id, searchParams, showToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const totalDuration = meeting
    ? Math.max(
        meeting.duration_seconds,
        meeting.segments[meeting.segments.length - 1]?.end_time || 60
      )
    : 60;

  // Advance currentTime smoothly while playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.1 * playbackRate;
        if (next >= totalDuration) {
          setIsPlaying(false);
          return totalDuration;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, playbackRate, totalDuration]);

  const handleSeek = (time: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, time));
    setCurrentTime(clamped);
    setSeekSignal((s) => s + 1);
  };

  const handleRegenerate = async () => {
    if (!meeting) return;
    setRegenerating(true);
    try {
      const updated = await regenerateAiNotes(meeting.id);
      setMeeting(updated);
      showToast("AI summary, TF-IDF tags & chapters regenerated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Regeneration failed", "error");
    } finally {
      setRegenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!meeting) return;
    if (!window.confirm(`Delete "${meeting.title}" permanently?`)) return;
    try {
      await deleteMeeting(meeting.id);
      showToast("Meeting deleted", "info");
      router.push("/");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-white dark:bg-[#171923]" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-2xl bg-white dark:bg-[#171923] lg:col-span-5" />
          <div className="h-96 animate-pulse rounded-2xl bg-white dark:bg-[#171923] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#171923]">
        <h2 className="text-lg font-semibold">Meeting not found</h2>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-fireflies-600 hover:underline">
          Back to Meetings Library
        </Link>
      </div>
    );
  }

  const resolvedAudioUrl = meeting.audio_url.startsWith("http")
    ? meeting.audio_url
    : `${API_BASE_URL}${meeting.audio_url}`;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 pb-4">
      {/* Meeting Top Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <Link
              href="/"
              className="no-print mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-fireflies-600 hover:underline dark:text-fireflies-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Meetings
            </Link>

            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {meeting.title}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                {formatMeetingDate(meeting.meeting_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                {formatDurationLabel(meeting.duration_seconds)}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {meeting.participants.map((person) => (
                  <span
                    key={person}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getSpeakerColorClass(
                      person
                    )}`}
                  >
                    <span className="font-bold">{getInitials(person)}</span>
                    {person}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Export, Edit, Regenerate & Delete Toolbar */}
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>

            <button
              type="button"
              onClick={handleRegenerate}
              disabled={regenerating}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
              {regenerating ? "Updating..." : "Refresh AI"}
            </button>

            <a
              href={getExportUrl(meeting.id, "md")}
              onClick={() => showToast("Exporting Markdown notes")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              .MD
            </a>

            <a
              href={getExportUrl(meeting.id, "txt")}
              onClick={() => showToast("Exporting TXT transcript")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              .TXT
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </button>

            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* Split-Pane Fireflies Workspace: Left (AI Summary + Tasks) | Right (Transcript) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SummaryPanel
            meetingId={meeting.id}
            summary={meeting.summary}
            tags={meeting.tags}
            chapters={meeting.chapters}
            actionItems={meeting.action_items}
            onSeek={handleSeek}
            onActionItemsChange={(items) => setMeeting({ ...meeting, action_items: items })}
          />
        </div>

        <div className="lg:col-span-7">
          <TranscriptPanel
            segments={meeting.segments}
            currentTime={currentTime}
            isPlaying={isPlaying}
            onSeek={handleSeek}
            onSegmentsChange={(segments) => setMeeting({ ...meeting, segments })}
          />
        </div>
      </div>

      {/* Pinned Media Player Bar */}
      <AudioPlayerBar
        audioUrl={resolvedAudioUrl}
        durationSeconds={totalDuration}
        currentTime={currentTime}
        isPlaying={isPlaying}
        playbackRate={playbackRate}
        seekSignal={seekSignal}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onSeek={handleSeek}
        onChangeRate={setPlaybackRate}
      />

      <EditMeetingModal
        isOpen={editOpen}
        meetingId={meeting.id}
        initialTitle={meeting.title}
        initialParticipants={meeting.participants}
        initialTags={meeting.tags}
        onClose={() => setEditOpen(false)}
        onUpdated={(updated) => setMeeting(updated)}
      />
    </div>
  );
}

export default function MeetingDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading meeting workspace...</div>}>
      <MeetingDetailContent />
    </Suspense>
  );
}
