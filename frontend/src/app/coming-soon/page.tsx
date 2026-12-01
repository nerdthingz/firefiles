"use client";

/**
 * coming-soon/page.tsx — Clean Fireflies-styled placeholder views for
 * Live Meeting Bot, Integrations (Zoom/Meet/CRM), Team Sharing, and Settings.
 */

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bot, CalendarCheck, Plug, Settings, ShieldCheck, Users, Video } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

function ComingSoonContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const tab = searchParams.get("tab") || "integrations";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#171923]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-fireflies-50 px-3 py-1 text-xs font-semibold text-fireflies-700 dark:bg-fireflies-500/20 dark:text-fireflies-200">
          Coming Soon
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
          {tab === "bot" && "Live Meeting Bot & Real-Time Speech-to-Text"}
          {tab === "integrations" && "Calendar, Video & CRM Integrations"}
          {tab === "team" && "Team Workspace & Collaboration"}
          {tab === "settings" && "Workspace & Notetaker Settings"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          This section is a placeholder in the post-meeting demo. Core transcript upload, AI summaries,
          TF-IDF topics, action items, and playback sync are live in your Meetings Library.
        </p>

        <div className="mt-5">
          <Link
            href="/"
            className="inline-flex items-center rounded-xl bg-fireflies-600 px-4 py-2 text-sm font-semibold text-white hover:bg-fireflies-700"
          >
            Back to Meetings Library
          </Link>
        </div>
      </div>

      {/* Placeholder Integration / Feature Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          {
            title: "Zoom & Google Meet Auto-Join",
            desc: "Automatically send Fred Notetaker bot to live calendar meetings.",
            icon: Video,
          },
          {
            title: "CRM Sync (HubSpot & Salesforce)",
            desc: "Push AI summaries and action items directly into deal records.",
            icon: Plug,
          },
          {
            title: "Live Speech-to-Text Engine",
            desc: "Real-time audio streaming transcription with speaker diarization.",
            icon: Bot,
          },
          {
            title: "Team Channels & Shared Soundbites",
            desc: "Role-based access control, Slack channels, and shared clips.",
            icon: Users,
          },
          {
            title: "Google / Outlook Calendar Sync",
            desc: "View upcoming meetings and configure auto-join rules.",
            icon: CalendarCheck,
          },
          {
            title: "Default Workspace Profile",
            desc: "Signed in as Alex Rivera (alex@acme.dev) · Standard Tier.",
            icon: tab === "settings" ? Settings : ShieldCheck,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#171923]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-fireflies-50 text-fireflies-600 dark:bg-fireflies-500/20 dark:text-fireflies-200">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    Coming Soon
                  </span>
                </div>
                <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                  {card.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {card.desc}
                </p>
              </div>

              <button
                type="button"
                onClick={() => showToast(`${card.title} is coming soon!`, "info")}
                className="mt-4 w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Notify Me
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ComingSoonPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <ComingSoonContent />
    </Suspense>
  );
}
