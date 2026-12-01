"use client";

/**
 * SummaryPanel.tsx — Left split-pane panel showing AI Summary, TF-IDF Topic Tags,
 * clickable Chapters, and full Action Items CRUD.
 */

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Circle,
  ListOrdered,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { createActionItem, deleteActionItem, updateActionItem } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";
import type { ActionItem, Chapter } from "@/types/meeting";
import { useToast } from "./ToastProvider";

interface SummaryPanelProps {
  meetingId: number;
  summary: string;
  tags: string[];
  chapters: Chapter[];
  actionItems: ActionItem[];
  onSeek: (time: number) => void;
  onActionItemsChange: (items: ActionItem[]) => void;
}

export function SummaryPanel({
  meetingId,
  summary,
  tags,
  chapters,
  actionItems,
  onSeek,
  onActionItemsChange,
}: SummaryPanelProps) {
  const { showToast } = useToast();

  // New action item form state
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [newAssignee, setNewAssignee] = useState("");
  const [newDue, setNewDue] = useState("");

  // Inline edit state for an existing task
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editDue, setEditDue] = useState("");

  const completedCount = actionItems.filter((item) => item.is_completed).length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    try {
      const created = await createActionItem(meetingId, {
        text: newText.trim(),
        assignee: newAssignee.trim() || undefined,
        due_date: newDue.trim() || undefined,
      });
      onActionItemsChange([...actionItems, created]);
      setNewText("");
      setNewAssignee("");
      setNewDue("");
      setAdding(false);
      showToast("Action item added");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not add action item", "error");
    }
  };

  const handleToggle = async (item: ActionItem) => {
    try {
      const updated = await updateActionItem(item.id, { is_completed: !item.is_completed });
      onActionItemsChange(actionItems.map((i) => (i.id === item.id ? updated : i)));
      showToast(updated.is_completed ? "Task marked complete" : "Task reopened");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update task", "error");
    }
  };

  const startEdit = (item: ActionItem) => {
    setEditingId(item.id);
    setEditText(item.text);
    setEditAssignee(item.assignee || "");
    setEditDue(item.due_date || "");
  };

  const handleSaveEdit = async (itemId: number) => {
    if (!editText.trim()) return;
    try {
      const updated = await updateActionItem(itemId, {
        text: editText.trim(),
        assignee: editAssignee.trim(),
        due_date: editDue.trim(),
      });
      onActionItemsChange(actionItems.map((i) => (i.id === itemId ? updated : i)));
      setEditingId(null);
      showToast("Action item updated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update task", "error");
    }
  };

  const handleDelete = async (itemId: number) => {
    try {
      await deleteActionItem(itemId);
      onActionItemsChange(actionItems.filter((i) => i.id !== itemId));
      showToast("Action item deleted", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not delete task", "error");
    }
  };

  return (
    <div className="space-y-5">
      {/* AI Overview Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-fireflies-50 text-fireflies-600 dark:bg-fireflies-500/20 dark:text-fireflies-200">
            <Sparkles className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100">
            AI Summary
          </h2>
        </div>

        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{summary}</p>

        {tags.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Tag className="mr-1 h-3.5 w-3.5 text-slate-400" />
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-fireflies-50 px-2.5 py-0.5 text-xs font-medium text-fireflies-700 dark:bg-fireflies-500/15 dark:text-fireflies-200"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Action Items / Tasks */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100">
              Action Items
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {completedCount} of {actionItems.length} completed
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            className="no-print inline-flex items-center gap-1 rounded-xl bg-fireflies-50 px-3 py-1.5 text-xs font-semibold text-fireflies-700 transition hover:bg-fireflies-100 dark:bg-fireflies-500/15 dark:text-fireflies-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </button>
        </div>

        {adding && (
          <form
            onSubmit={handleAdd}
            className="no-print mb-3 space-y-2 rounded-xl border border-fireflies-200 bg-fireflies-50/40 p-3 dark:border-fireflies-500/30 dark:bg-fireflies-500/10"
          >
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="What needs to be done?"
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                placeholder="Assignee (optional)"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
                placeholder="Due (e.g., By Friday)"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-fireflies-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-fireflies-600 px-3 py-1 text-xs font-semibold text-white hover:bg-fireflies-700"
              >
                Save Task
              </button>
            </div>
          </form>
        )}

        {actionItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No action items yet. Click &ldquo;Add Task&rdquo; to track follow-ups.
          </p>
        ) : (
          <ul className="space-y-2">
            {actionItems.map((item) => (
              <li
                key={item.id}
                className="group rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-slate-200 dark:border-slate-800 dark:bg-slate-900/50"
              >
                {editingId === item.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editAssignee}
                        onChange={(e) => setEditAssignee(e.target.value)}
                        placeholder="Assignee"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <input
                        type="text"
                        value={editDue}
                        onChange={(e) => setEditDue(e.target.value)}
                        placeholder="Due date"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item.id)}
                        className="rounded bg-fireflies-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      className="mt-0.5 shrink-0 text-fireflies-600 transition hover:scale-110"
                      aria-label={item.is_completed ? "Mark incomplete" : "Mark complete"}
                    >
                      {item.is_completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-400" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm ${
                          item.is_completed
                            ? "text-slate-400 line-through dark:text-slate-500"
                            : "text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {item.text}
                      </p>
                      {(item.assignee || item.due_date) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {item.assignee && (
                            <span className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">
                              {item.assignee}
                            </span>
                          )}
                          {item.due_date && (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                              {item.due_date}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="no-print flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
                        title="Edit task"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        title="Delete task"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Key Topics / Chapters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <div className="mb-3 flex items-center gap-2">
          <ListOrdered className="h-4 w-4 text-fireflies-500" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800 dark:text-slate-100">
            Topic Outline & Chapters
          </h2>
        </div>

        {chapters.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chapters will appear when a transcript is analyzed.
          </p>
        ) : (
          <div className="space-y-2.5">
            {chapters.map((chapter, idx) => (
              <button
                key={`${chapter.title}-${idx}`}
                type="button"
                onClick={() => onSeek(chapter.start_time)}
                className="w-full rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-left transition hover:border-fireflies-200 hover:bg-fireflies-50/50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-fireflies-500/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {chapter.title}
                  </span>
                  <span className="shrink-0 rounded-md bg-fireflies-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-fireflies-700 dark:bg-fireflies-500/20 dark:text-fireflies-200">
                    {formatTimestamp(chapter.start_time)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {chapter.summary}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
