"use client";

/**
 * AudioPlayerBar.tsx — Pinned Fireflies-style media player with seek bar, speed toggle, and sample WAV playback.
 *
 * Connects to:
 * - meetings/[id]/page.tsx (receives `currentTime`, `duration`, `isPlaying`, `seekSignal` and emits `onSeek`)
 */

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from "lucide-react";
import { formatTimestamp } from "@/lib/format";

interface AudioPlayerBarProps {
  audioUrl: string;
  durationSeconds: number;
  currentTime: number;
  isPlaying: boolean;
  playbackRate: number;
  seekSignal: number;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onChangeRate: (rate: number) => void;
}

const RATES = [1, 1.25, 1.5, 2];

export function AudioPlayerBar({
  audioUrl,
  durationSeconds,
  currentTime,
  isPlaying,
  playbackRate,
  seekSignal,
  onTogglePlay,
  onSeek,
  onChangeRate,
}: AudioPlayerBarProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [muted, setMuted] = useState(false);

  const safeDuration = Math.max(durationSeconds, 1);
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  // Sync HTML5 audio play/pause state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.play().catch(() => {
        // Browsers allow playback after click; timer continues smoothly even if blocked
      });
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  // Keep HTML5 audio speed matched to selected playbackRate
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Only reposition the underlying WAV element when user explicitly seeks
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audio.duration || Number.isNaN(audio.duration)) return;
    audio.currentTime = currentTime % audio.duration;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekSignal]);

  const cycleRate = () => {
    const idx = RATES.indexOf(playbackRate);
    onChangeRate(RATES[(idx + 1) % RATES.length]);
  };

  return (
    <div className="no-print sticky bottom-0 z-20 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-[#171923]/95 sm:px-6">
      <audio ref={audioRef} src={audioUrl} loop muted={muted} preload="auto" />

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
        {/* Play/Pause & Skip Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - 10))}
            title="Rewind 10 seconds"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-r from-[#E82A73] to-[#6348C4] text-white shadow-sm transition hover:opacity-95"
            aria-label={isPlaying ? "Pause meeting audio" : "Play meeting audio"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => onSeek(Math.min(safeDuration, currentTime + 10))}
            title="Forward 10 seconds"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <RotateCw className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Seek Bar */}
        <div className="flex flex-1 items-center gap-3">
          <span className="w-12 text-right font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
            {formatTimestamp(currentTime)}
          </span>

          <div className="relative flex flex-1 items-center">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#E82A73] to-[#6348C4] transition-all duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.5}
              value={Math.min(safeDuration, currentTime)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek meeting playback"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>

          <span className="w-12 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {formatTimestamp(safeDuration)}
          </span>
        </div>

        {/* Speed & Volume */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={cycleRate}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Change playback speed"
          >
            {playbackRate}x
          </button>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            title={muted ? "Unmute sample audio" : "Mute sample audio"}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
