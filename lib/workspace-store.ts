/**
 * Non-React pub/sub store for the shared `WorkspaceSnapshot` (ARCHITECTURE.md §4.3).
 *
 * Deliberately NOT React Context: editor keystrokes flowing through the WpilibWorkbench
 * embed would otherwise re-render the whole lesson tree. Instead this is a plain module-
 * level store with manual subscribe/notify, exposed to React via `useWorkspaceSnapshot`
 * (built on `useSyncExternalStore` so React only re-renders subscribed components).
 *
 * Both embeds read/write this:
 *  - `WpilibWorkbench` writes `activeFile` / `fileContents` / `lastRunState` as the student
 *    edits/builds/runs code.
 *  - `AiAssistantPanel` reads it to answer "what does the student's code look like right
 *    now" without a direct prop coupling between the two embed components.
 */

import { useSyncExternalStore } from "react";
import type { WorkspaceSnapshot } from "./types";

type Listener = () => void;

/** One snapshot per lessonId — a student may have visited more than one lesson's workbench. */
const snapshots = new Map<string, WorkspaceSnapshot>();
const listeners = new Set<Listener>();

// Memoized per lessonId. `emptySnapshot` backs both `getSnapshot` (via getWorkspaceSnapshot,
// before any real update has landed) and `getServerSnapshot` in useSyncExternalStore below —
// both require a stable object reference across calls, or React sees a "new" snapshot every
// render and loops forever ("Maximum update depth exceeded").
const emptySnapshotCache = new Map<string, WorkspaceSnapshot>();
function emptySnapshot(lessonId: string): WorkspaceSnapshot {
  let snapshot = emptySnapshotCache.get(lessonId);
  if (!snapshot) {
    snapshot = { lessonId, lastRunState: "idle" };
    emptySnapshotCache.set(lessonId, snapshot);
  }
  return snapshot;
}

function notify() {
  for (const listener of listeners) listener();
}

/** Read the current snapshot for a lesson (never mutates; returns a stable empty default). */
export function getWorkspaceSnapshot(lessonId: string): WorkspaceSnapshot {
  return snapshots.get(lessonId) ?? emptySnapshot(lessonId);
}

/**
 * Shallow-merge a patch into the snapshot for `lessonId` and notify subscribers.
 * `fileContents` is merged key-by-key rather than replaced wholesale, so callers can
 * update a single file without re-sending the whole workspace.
 */
export function updateWorkspaceSnapshot(
  lessonId: string,
  patch: Partial<Omit<WorkspaceSnapshot, "lessonId" | "fileContents">> & {
    fileContents?: Record<string, string>;
  },
): void {
  const current = getWorkspaceSnapshot(lessonId);
  const next: WorkspaceSnapshot = {
    ...current,
    ...patch,
    fileContents: patch.fileContents
      ? { ...current.fileContents, ...patch.fileContents }
      : current.fileContents,
  };
  snapshots.set(lessonId, next);
  notify();
}

/** Reset a lesson's snapshot (e.g. when a workbench session ends). */
export function resetWorkspaceSnapshot(lessonId: string): void {
  snapshots.set(lessonId, emptySnapshot(lessonId));
  notify();
}

export function subscribeWorkspaceSnapshot(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: re-renders only the calling component when `lessonId`'s snapshot changes. */
export function useWorkspaceSnapshot(lessonId: string): WorkspaceSnapshot {
  return useSyncExternalStore(
    subscribeWorkspaceSnapshot,
    () => getWorkspaceSnapshot(lessonId),
    () => emptySnapshot(lessonId), // server snapshot
  );
}
