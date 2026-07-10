"use client";

/**
 * A stable, per-browser student identity — this is what keeps each student's WPILib
 * workbench routed to their own Vercel Sandbox (see app/api/workbench-session/route.ts,
 * which names each sandbox `wpilib-<studentId>-<lessonId>`). Without this, every visitor
 * would resolve to the same sandbox name and share one code-server instance/filesystem.
 *
 * Generated once and persisted in localStorage — no login, matching this site's
 * no-auth-required model, but still unique per browser/device.
 */

import { useEffect, useState } from "react";

const STORAGE_KEY = "frc-tutorial:student-id";

function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // Fallback for older browsers without crypto.randomUUID.
  return `student-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Read the persisted id, creating and storing one on first call. SSR-unsafe — client only. */
export function getOrCreateStudentId(): string {
  const existing = window.localStorage.getItem(STORAGE_KEY);
  if (existing) return existing;
  const id = generateId();
  window.localStorage.setItem(STORAGE_KEY, id);
  return id;
}

/**
 * React hook giving the current browser's student id. Null on the server and during the
 * very first client render (deterministic, avoids a hydration mismatch) — resolves to the
 * real, persisted id right after mount.
 */
export function useStudentId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    setId(getOrCreateStudentId());
  }, []);
  return id;
}
