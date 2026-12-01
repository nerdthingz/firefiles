"use client";

/**
 * AppShell.tsx — Persistent Fireflies workspace navigation (sidebar, top navbar, global search, dark mode).
 *
 * Connects to:
 * - lib/api.ts (`searchGlobalTranscripts` for cross-meeting search dropdown)
 * - NewMeetingModal.tsx (opens from sidebar CTA and navigates to newly created meeting)
 */

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Bot,
  FolderKanban,
  Menu,
  Moon,
  Plus,
  Plug,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import { searchGlobalTranscripts } from "@/lib/api";
import { formatTimestamp } from "@/lib/format";
import type { GlobalSearchHit, MeetingDetail } from "@/types/meeting";
import { NewMeetingModal } from "./NewMeetingModal";
import { useTheme } from "./ThemeProvider";

function FirefliesLogoMark({
  className = "h-9 w-9",
  roundedClass = "rounded-xl",
  failed,
  onFail,
}: {
  className?: string;
  roundedClass?: string;
  failed: boolean;
  onFail: () => void;
}) {
  const uid = useId();
  if (!failed) {
    return (
      // Uses official Fireflies logo PNG; falls back to matching 4-piece SVG if missing
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/fireflies-logo.png"
        alt="Fireflies.ai logo"
        onError={onFail}
        className={`${className} ${roundedClass} shrink-0 object-cover shadow-sm`}
      />
    );
  }
  return (
    <svg viewBox="0 0 36 36" className={`${className} ${roundedClass} shrink-0 shadow-sm`} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-tl`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9C4DE2" />
          <stop offset="100%" stopColor="#C63BA2" />
        </linearGradient>
        <linearGradient id={`${uid}-wing`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C63BA2" />
          <stop offset="100%" stopColor="#EB2B7E" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="#0C0826" />
      <rect x="8" y="7" width="6.5" height="7" fill={`url(#${uid}-tl)`} />
      <path d="M16 7 H21.5 A6.5 7 0 0 1 28 14 H16 Z" fill={`url(#${uid}-wing)`} />
      <path d="M8 15.5 H14.5 V29 A6.5 6.5 0 0 1 8 22.5 Z" fill={`url(#${uid}-wing)`} />
      <rect x="16" y="15.5" width="6.5" height="6.5" fill="#F43184" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  // Global cross-meeting search state
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchHits, setSearchHits] = useState<GlobalSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Allow any child page (e.g. Dashboard "+ New Meeting" button) to open the shared upload modal
  useEffect(() => {
    const openHandler = () => setModalOpen(true);
    window.addEventListener("fireflies:open-new-meeting", openHandler);
    return () => window.removeEventListener("fireflies:open-new-meeting", openHandler);
  }, []);

  // Debounced global search across all transcript lines
  useEffect(() => {
    const trimmed = globalQuery.trim();
    if (!trimmed) {
      setSearchHits([]);
      setDropdownOpen(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const hits = await searchGlobalTranscripts(trimmed);
        setSearchHits(hits);
        setDropdownOpen(true);
      } catch {
        setSearchHits([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [globalQuery]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleMeetingCreated = (created: MeetingDetail) => {
    window.dispatchEvent(new CustomEvent("fireflies:meeting-created", { detail: created }));
    router.push(`/meetings/${created.id}`);
  };

  const navItems = [
    { label: "Meetings", href: "/", icon: FolderKanban, badge: null, active: pathname === "/" || pathname.startsWith("/meetings/") },
    { label: "Live Bot", href: "/coming-soon?tab=bot", icon: Bot, badge: "Soon", active: false },
    { label: "Integrations", href: "/coming-soon?tab=integrations", icon: Plug, badge: "Soon", active: false },
    { label: "Team & Sharing", href: "/coming-soon?tab=team", icon: Users, badge: "Soon", active: false },
    { label: "Settings", href: "/coming-soon?tab=settings", icon: Settings, badge: null, active: false },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3.5 py-5 dark:bg-[#110D2B]">
      <div>
        {/* Fireflies Brand Header */}
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2" onClick={() => setMobileOpen(false)}>
          <FirefliesLogoMark
            className="h-9 w-9"
            roundedClass="rounded-xl"
            failed={logoImgFailed}
            onFail={() => setLogoImgFailed(true)}
          />
          <div className="flex items-baseline">
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              fireflies
            </span>
            <span className="text-sm font-bold text-[#E82A73]">.ai</span>
          </div>
        </Link>

        {/* Primary Capture / Upload Action */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setModalOpen(true);
          }}
          className="mb-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E82A73] to-[#6348C4] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          New / Upload Meeting
        </button>

        {/* Workspace Navigation */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  item.active
                    ? "bg-fireflies-50 text-fireflies-700 dark:bg-fireflies-500/15 dark:text-fireflies-200"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Default Logged-In Workspace User Placeholder */}
      <div className="space-y-3">
        <div className="rounded-xl border border-fireflies-100 bg-fireflies-50/60 p-3 dark:border-fireflies-500/20 dark:bg-fireflies-500/10">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-fireflies-700 dark:text-fireflies-200">
            <Sparkles className="h-3.5 w-3.5" />
            AI Notetaker Active
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            Upload .txt, .vtt, or .json transcripts for instant summaries & tags.
          </p>
        </div>

        <Link
          href="/coming-soon?tab=settings"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-2.5 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
        >
          <FirefliesLogoMark
            className="h-7 w-7"
            roundedClass="rounded-lg"
            failed={logoImgFailed}
            onFail={() => setLogoImgFailed(true)}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
              Upcoming
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              Coming soon
            </p>
          </div>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 border-r border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-[#110D2B]/90 sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Cross-Meeting Transcript Search */}
            <div ref={searchBoxRef} className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                onFocus={() => searchHits.length > 0 && setDropdownOpen(true)}
                placeholder="Search across all transcripts & speakers..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm outline-none transition focus:border-fireflies-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalQuery("");
                    setDropdownOpen(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Search Results Popover */}
              {dropdownOpen && (
                <div className="absolute left-0 right-0 top-12 z-50 max-h-96 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-[#171923]">
                  {searching ? (
                    <p className="p-3 text-xs text-slate-500">Searching all transcripts...</p>
                  ) : searchHits.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No transcript matches found.</p>
                  ) : (
                    <div className="space-y-1">
                      {searchHits.map((hit) => (
                        <button
                          key={hit.segment_id}
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            setGlobalQuery("");
                            router.push(`/meetings/${hit.meeting_id}?t=${Math.floor(hit.start_time)}`);
                          }}
                          className="w-full rounded-xl p-2.5 text-left transition hover:bg-fireflies-50 dark:hover:bg-slate-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-fireflies-600 dark:text-fireflies-200">
                              {hit.meeting_title}
                            </span>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {formatTimestamp(hit.start_time)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-semibold">{hit.speaker}:</span> {hit.text}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Navbar Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-fireflies-600" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-[#171923]">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Notifications
                  </p>
                  <div className="mt-2 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="rounded-xl bg-fireflies-50/70 p-2.5 dark:bg-fireflies-500/10">
                      AI notes & action items are ready for your seeded meetings.
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                      Live Bot calendar auto-join is marked Coming Soon.
                    </div>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/coming-soon?tab=settings"
              className="hidden items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 sm:inline-flex"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <NewMeetingModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={handleMeetingCreated}
      />
    </div>
  );
}
