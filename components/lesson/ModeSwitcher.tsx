"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { clsx } from "@/lib/clsx";

export type LessonMode = "lecture" | "practice";

export function useLessonMode(): LessonMode {
  const searchParams = useSearchParams();
  const raw = searchParams.get("mode");
  return raw === "practice" ? "practice" : "lecture";
}

/**
 * Toggles `?mode=lecture|practice` in place (ARCHITECTURE.md §3). Uses `router.replace` so
 * the toggle doesn't grow browser history, and `scroll: false` so switching modes mid-class
 * doesn't jump the mentor's scroll position.
 */
export function ModeSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const mode = useLessonMode();

  const setMode = (next: LessonMode) => {
    const params = new URLSearchParams(window.location.search);
    params.set("mode", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <div role="tablist" aria-label="Lesson mode" className="inline-flex rounded-md border border-slate-300 p-0.5 dark:border-slate-700">
      {(["lecture", "practice"] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="tab"
          aria-selected={mode === value}
          onClick={() => setMode(value)}
          className={clsx(
            "rounded px-3 py-1.5 text-sm font-medium capitalize transition-colors",
            mode === value
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
          )}
        >
          {value}
        </button>
      ))}
    </div>
  );
}
