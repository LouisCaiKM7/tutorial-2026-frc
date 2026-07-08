/**
 * localStorage-backed progress store used by `ProgressChecklist` (ARCHITECTURE.md §7).
 *
 * One `LessonProgress` record per lesson, keyed in localStorage. Real persistence (not a
 * stub) since the mentor relies on this live in class. SSR-safe: all localStorage access
 * is guarded behind `typeof window !== "undefined"`, and the store exposes a
 * `useSyncExternalStore`-based hook so React components re-render when progress changes
 * (including changes made from another tab, via the `storage` event).
 */

import { useCallback, useSyncExternalStore } from "react";
import type { LessonProgress } from "./types";

const STORAGE_PREFIX = "frc-tutorial:progress:";

function storageKey(lessonId: string): string {
  return `${STORAGE_PREFIX}${lessonId}`;
}

// Memoized per lessonId — also used as `getServerSnapshot`, which has the same stable-
// reference requirement as getSnapshot (see snapshotCache below).
const emptySnapshotCache = new Map<string, LessonProgress>();
function emptyProgress(lessonId: string): LessonProgress {
  let snapshot = emptySnapshotCache.get(lessonId);
  if (!snapshot) {
    snapshot = { lessonId, completedItemIds: [], updatedAt: new Date(0).toISOString() };
    emptySnapshotCache.set(lessonId, snapshot);
  }
  return snapshot;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

// `getLessonProgress` doubles as `useSyncExternalStore`'s getSnapshot, which requires a
// stable object reference when nothing has changed (React compares by Object.is) — without
// this cache every call parsed a fresh object, so React saw a "new" snapshot on every
// render and looped forever ("Maximum update depth exceeded").
const snapshotCache = new Map<string, { raw: string | null; snapshot: LessonProgress }>();

export function getLessonProgress(lessonId: string): LessonProgress {
  if (!isBrowser()) return emptyProgress(lessonId);

  const raw = window.localStorage.getItem(storageKey(lessonId));
  const cached = snapshotCache.get(lessonId);
  if (cached && cached.raw === raw) return cached.snapshot;

  let snapshot: LessonProgress;
  try {
    if (!raw) {
      snapshot = emptyProgress(lessonId);
    } else {
      const parsed = JSON.parse(raw) as LessonProgress;
      snapshot = Array.isArray(parsed.completedItemIds) ? parsed : emptyProgress(lessonId);
    }
  } catch {
    snapshot = emptyProgress(lessonId);
  }
  snapshotCache.set(lessonId, { raw, snapshot });
  return snapshot;
}

function writeLessonProgress(progress: LessonProgress): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(storageKey(progress.lessonId), JSON.stringify(progress));
  // localStorage's own `storage` event only fires in *other* tabs/windows, not this one —
  // dispatch a synthetic one so same-tab subscribers (useSyncExternalStore) re-render too.
  window.dispatchEvent(new StorageEvent("storage", { key: storageKey(progress.lessonId) }));
}

export function setItemComplete(lessonId: string, itemId: string, complete: boolean): void {
  const current = getLessonProgress(lessonId);
  const has = current.completedItemIds.includes(itemId);
  if (complete === has) return;
  const completedItemIds = complete
    ? [...current.completedItemIds, itemId]
    : current.completedItemIds.filter((id) => id !== itemId);
  writeLessonProgress({ lessonId, completedItemIds, updatedAt: new Date().toISOString() });
}

export function toggleItemComplete(lessonId: string, itemId: string): void {
  const current = getLessonProgress(lessonId);
  setItemComplete(lessonId, itemId, !current.completedItemIds.includes(itemId));
}

export function clearLessonProgress(lessonId: string): void {
  writeLessonProgress(emptyProgress(lessonId));
}

function subscribe(lessonId: string, listener: () => void): () => void {
  const handler = (event: StorageEvent) => {
    if (!event.key || event.key === storageKey(lessonId)) listener();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

/** React hook giving live, persisted progress for one lesson plus a toggle callback. */
export function useLessonProgress(lessonId: string): {
  progress: LessonProgress;
  toggle: (itemId: string) => void;
  setComplete: (itemId: string, complete: boolean) => void;
} {
  const progress = useSyncExternalStore(
    (listener) => subscribe(lessonId, listener),
    () => getLessonProgress(lessonId),
    () => emptyProgress(lessonId),
  );

  const toggle = useCallback((itemId: string) => toggleItemComplete(lessonId, itemId), [lessonId]);
  const setComplete = useCallback(
    (itemId: string, complete: boolean) => setItemComplete(lessonId, itemId, complete),
    [lessonId],
  );

  return { progress, toggle, setComplete };
}
