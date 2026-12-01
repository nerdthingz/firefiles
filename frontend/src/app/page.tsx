"use client";

/**
 * page.tsx — Fireflies Meetings Library / Dashboard.
 * Supports search, participant filtering, TF-IDF tag filtering, date range filtering,
 * recency sorting, editing meeting metadata, and deleting meetings.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Calendar, CheckSquare, Clock, FilterX, FolderOpen, Plus, Search, Sparkles } from "lucide-react";
import { EditMeetingModal } from "@/components/EditMeetingModal";
import { MeetingCard } from "@/components/MeetingCard";
import { useToast } from "@/components/ToastProvider";
import { deleteMeeting, fetchMeetings } from "@/lib/api";
import type { MeetingListItem } from "@/types/meeting";

export default function MeetingsLibraryPage() {
  const { showToast } = useToast();

  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [knownParticipants, setKnownParticipants] = useState<string[]>([]);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Library filters
  const [query, setQuery] = useState("");
  const [participant, setParticipant] = useState("");
  const [activeTag, setActiveTag] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  // Edit modal state
  const [editingMeeting, setEditingMeeting] = useState<MeetingListItem | null>(null);

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchMeetings({
        q: query.trim() || undefined,
        participant: participant || undefined,
        tag: activeTag || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort,
      });
      setMeetings(data);
      setKnownParticipants((prev) => {
        const merged = new Set(prev);
        data.forEach((m) => m.participants.forEach((p) => merged.add(p)));
        return Array.from(merged).sort();
      });
      setKnownTags((prev) => {
        const merged = new Set(prev);
        data.forEach((m) => m.tags.forEach((t) => merged.add(t)));
        return Array.from(merged).slice(0, 14);
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not load meetings", "error");
    } finally {
      setLoading(false);
    }
  }, [query, participant, activeTag, dateFrom, dateTo, sort, showToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMeetings();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadMeetings]);

  useEffect(() => {
    const onCreated = () => loadMeetings();
    window.addEventListener("fireflies:meeting-created", onCreated);
    return () => window.removeEventListener("fireflies:meeting-created", onCreated);
  }, [loadMeetings]);

  const allParticipants = knownParticipants;
  const allTags = knownTags;

  const totalMinutes = useMemo(
    () => Math.round(meetings.reduce((sum, m) => sum + m.duration_seconds, 0) / 60),
    [meetings]
  );

  const totalTasks = useMemo(
    () => meetings.reduce((sum, m) => sum + m.action_item_count, 0),
    [meetings]
  );

  const hasFilters = Boolean(query || participant || activeTag || dateFrom || dateTo);

  const clearFilters = () => {
    setQuery("");
    setParticipant("");
    setActiveTag("");
    setDateFrom("");
    setDateTo("");
  };

  const handleDelete = async (meeting: MeetingListItem) => {
    if (!window.confirm(`Delete "${meeting.title}" and all its transcript notes?`)) return;
    try {
      await deleteMeeting(meeting.id);
      setMeetings((prev) => prev.filter((m) => m.id !== meeting.id));
      showToast("Meeting deleted", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Meetings Library
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse recorded meetings, AI summaries, TF-IDF topics, and interactive transcripts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("fireflies:open-new-meeting"))}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E82A73] to-[#6348C4] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          New / Upload Meeting
        </button>
      </div>

      {/* Quick Stats Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fireflies-50 text-fireflies-600 dark:bg-fireflies-500/20 dark:text-fireflies-200">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Meetings</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{meetings.length}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time Transcribed</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{totalMinutes} min</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Action Items</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{totalTasks}</p>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, summary, or speaker..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={participant}
              onChange={(e) => setParticipant(e.target.value)}
              aria-label="Filter by participant"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Participants</option>
              {allParticipants.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="From date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="To date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => setSort((s) => (s === "newest" ? "oldest" : "newest"))}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              {sort === "newest" ? "Newest first" : "Oldest first"}
            </button>
          </div>
        </div>

        {/* TF-IDF Topic Tag Filter Pills */}
        {(allTags.length > 0 || hasFilters) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="mr-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Topics:
            </span>
            <button
              type="button"
              onClick={() => setActiveTag("")}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                !activeTag
                  ? "bg-fireflies-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              All
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(activeTag === tag ? "" : tag)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                  activeTag.toLowerCase() === tag.toLowerCase()
                    ? "bg-fireflies-600 text-white"
                    : "bg-fireflies-50 text-fireflies-700 hover:bg-fireflies-100 dark:bg-fireflies-500/15 dark:text-fireflies-200"
                }`}
              >
                #{tag}
              </button>
            ))}

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <FilterX className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Meetings List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#171923]"
            />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-700 dark:bg-[#171923]">
          <FolderOpen className="mb-3 h-10 w-10 text-slate-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No meetings match your filters
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Try clearing active filters or upload a new .txt, .vtt, or .json transcript.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {meetings.map((meeting) => (
            <MeetingCard
              key={meeting.id}
              meeting={meeting}
              activeTag={activeTag}
              onSelectTag={setActiveTag}
              onEdit={setEditingMeeting}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {editingMeeting && (
        <EditMeetingModal
          isOpen={Boolean(editingMeeting)}
          meetingId={editingMeeting.id}
          initialTitle={editingMeeting.title}
          initialParticipants={editingMeeting.participants}
          initialTags={editingMeeting.tags}
          onClose={() => setEditingMeeting(null)}
          onUpdated={() => loadMeetings()}
        />
      )}
    </div>
  );
}
