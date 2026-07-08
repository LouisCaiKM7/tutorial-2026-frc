"use client";

import * as React from "react";
import { clsx } from "@/lib/clsx";
import type { AgendaSegment } from "@/lib/types";

export interface AgendaTimerProps {
  lessonId: string;
  segments: AgendaSegment[];
  totalMinutes: number;
  className?: string;
}

interface TimerState {
  /** epoch ms when the timer was last (re)started; null while paused/not started. */
  startedAt: number | null;
  /** accumulated elapsed ms from all previous running periods. */
  accumulatedMs: number;
}

function storageKey(lessonId: string): string {
  return `frc-tutorial:agenda-timer:${lessonId}`;
}

function loadState(lessonId: string): TimerState {
  if (typeof window === "undefined") return { startedAt: null, accumulatedMs: 0 };
  try {
    const raw = window.localStorage.getItem(storageKey(lessonId));
    if (!raw) return { startedAt: null, accumulatedMs: 0 };
    const parsed = JSON.parse(raw) as TimerState;
    return {
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : null,
      accumulatedMs: typeof parsed.accumulatedMs === "number" ? parsed.accumulatedMs : 0,
    };
  } catch {
    return { startedAt: null, accumulatedMs: 0 };
  }
}

function saveState(lessonId: string, state: TimerState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(lessonId), JSON.stringify(state));
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

/**
 * Mentor pacing tool (ARCHITECTURE.md §7) — real elapsed/remaining time tracking per
 * segment, an over-time flag, and a presenter mode for the projector. State (start time +
 * accumulated elapsed) persists to localStorage per lesson so a page refresh mid-class
 * doesn't reset the clock.
 */
export function AgendaTimer({ lessonId, segments, totalMinutes, className }: AgendaTimerProps) {
  // Deterministic initial state (no localStorage/Date.now() read) so the very first client
  // render matches the server-rendered HTML exactly — reading real, possibly-nonzero
  // persisted state or the wall clock here caused a hydration mismatch (different text on
  // server vs. first client paint). The real state loads in immediately after mount, below,
  // which is a normal client-only update React allows to differ from the SSR snapshot.
  const [state, setState] = React.useState<TimerState>({ startedAt: null, accumulatedMs: 0 });
  const [now, setNow] = React.useState<number | null>(null);
  const [presenterMode, setPresenterMode] = React.useState(false);

  React.useEffect(() => {
    setState(loadState(lessonId));
    setNow(Date.now());
  }, [lessonId]);

  const running = state.startedAt !== null;

  React.useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  const elapsedMs =
    state.accumulatedMs + (running && state.startedAt !== null && now !== null ? now - state.startedAt : 0);
  const elapsedMinutes = elapsedMs / 60_000;

  const start = () => {
    const next: TimerState = { startedAt: Date.now(), accumulatedMs: state.accumulatedMs };
    setState(next);
    saveState(lessonId, next);
    setNow(Date.now());
  };

  const pause = () => {
    const next: TimerState = {
      startedAt: null,
      accumulatedMs: elapsedMs,
    };
    setState(next);
    saveState(lessonId, next);
  };

  const reset = () => {
    const next: TimerState = { startedAt: null, accumulatedMs: 0 };
    setState(next);
    saveState(lessonId, next);
    setNow(Date.now());
  };

  // Find the current segment: walk cumulative minutes until elapsed falls inside one.
  let cumulative = 0;
  let currentIndex = segments.length > 0 ? segments.length - 1 : -1;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (!segment) continue;
    if (elapsedMinutes < cumulative + segment.minutes) {
      currentIndex = i;
      break;
    }
    cumulative += segment.minutes;
  }
  const currentSegment = currentIndex >= 0 ? segments[currentIndex] : undefined;
  const segmentElapsedMinutes = currentSegment ? elapsedMinutes - cumulative : 0;
  const segmentRemainingMs = currentSegment
    ? Math.max(0, currentSegment.minutes - segmentElapsedMinutes) * 60_000
    : 0;

  const overTime = elapsedMinutes > totalMinutes;
  const totalRemainingMs = Math.max(0, totalMinutes - elapsedMinutes) * 60_000;

  return (
    <div
      className={clsx(
        "rounded-lg border border-slate-200 p-4 dark:border-slate-800",
        presenterMode && "fixed inset-x-0 bottom-0 z-50 rounded-none border-x-0 border-b-0 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.15)] dark:bg-slate-950",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Agenda timer</h3>
        <button
          type="button"
          onClick={() => setPresenterMode((v) => !v)}
          className="text-xs font-medium text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
        >
          {presenterMode ? "Exit presenter mode" : "Presenter mode"}
        </button>
      </div>

      <div className={clsx("flex items-baseline gap-3", presenterMode && "justify-center py-2")}>
        <span
          className={clsx(
            "font-mono font-bold tabular-nums",
            presenterMode ? "text-5xl" : "text-2xl",
            overTime ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-slate-100",
          )}
        >
          {formatDuration(elapsedMs)}
        </span>
        <span className="text-sm text-slate-500 dark:text-slate-400">
          / {totalMinutes} min{overTime ? " — over time" : ` (${formatDuration(totalRemainingMs)} left)`}
        </span>
      </div>

      {currentSegment ? (
        <p className={clsx("mt-1 text-slate-600 dark:text-slate-300", presenterMode ? "text-center text-lg" : "text-sm")}>
          Current: <span className="font-medium">{currentSegment.label}</span>
          {" — "}
          {formatDuration(segmentRemainingMs)} left in segment
        </p>
      ) : null}

      <div className="mt-3 flex gap-2">
        {!running ? (
          <button
            type="button"
            onClick={start}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            {state.accumulatedMs > 0 ? "Resume" : "Start"}
          </button>
        ) : (
          <button
            type="button"
            onClick={pause}
            className="rounded-md bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
          >
            Pause
          </button>
        )}
        <button
          type="button"
          onClick={reset}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
