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

function emptyProgress(lessonId: string): LessonProgress {
  return { lessonId, completedItemIds: [], updatedAt: new Date(0).toISOString() };
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function getLessonProgress(lessonId: string): LessonProgress {
  if (!isBrowser()) return emptyProgress(lessonId);
  try {
    const raw = window.localStorage.getItem(storageKey(lessonId));
    if (!raw) return emptyProgress(lessonId);
    const parsed = JSON.parse(raw) as LessonProgress;
    if (!Array.isArray(parsed.completedItemIds)) return emptyProgress(lessonId);
    return parsed;
  } catch {
    return emptyProgress(lessonId);
  }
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
