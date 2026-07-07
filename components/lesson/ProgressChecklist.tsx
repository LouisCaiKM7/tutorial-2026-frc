"use client";

import * as React from "react";
import { clsx } from "@/lib/clsx";
import { useLessonProgress } from "@/lib/progress-store";

export interface ChecklistItemInput {
  id: string;
  label: string;
}

export interface ProgressChecklistProps {
  lessonId: string;
  items: ChecklistItemInput[];
  /** Read-only projector variant (ARCHITECTURE.md §7) — shows progress without letting the
   * projected view be toggled by accident. */
  readOnly?: boolean;
  className?: string;
}

/**
 * Mentor pacing tool (ARCHITECTURE.md §7) — localStorage-backed checklist of a lesson's
 * agenda segments/exercises, via `lib/progress-store.ts`. Real persistence, not a stub.
 */
export function ProgressChecklist({ lessonId, items, readOnly = false, className }: ProgressChecklistProps) {
  const { progress, toggle } = useLessonProgress(lessonId);
  const completedCount = items.filter((item) => progress.completedItemIds.includes(item.id)).length;

  return (
    <div className={clsx("rounded-lg border border-slate-200 p-4 dark:border-slate-800", className)}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Progress</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {completedCount}/{items.length}
        </span>
      </div>
      <ul className="space-y-2">
        {items.map((item) => {
          const complete = progress.completedItemIds.includes(item.id);
          return (
            <li key={item.id}>
              <label
                className={clsx(
                  "flex cursor-pointer items-start gap-2 text-sm",
                  readOnly && "cursor-default",
                )}
              >
                <input
                  type="checkbox"
                  checked={complete}
                  disabled={readOnly}
                  onChange={() => !readOnly && toggle(item.id)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600"
                />
                <span
                  className={clsx(
                    complete
                      ? "text-slate-400 line-through dark:text-slate-500"
                      : "text-slate-700 dark:text-slate-200",
                  )}
                >
                  {item.label}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
