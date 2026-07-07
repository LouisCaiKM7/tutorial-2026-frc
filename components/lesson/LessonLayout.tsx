import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { AgendaTimer } from "@/components/lesson/AgendaTimer";
import { ProgressChecklist } from "@/components/lesson/ProgressChecklist";
import { ModeSwitcher } from "@/components/lesson/ModeSwitcher";
import { getAdjacentLessons, getChecklistItems } from "@/lib/lessons";
import type { LessonMeta } from "@/lib/types";

export interface LessonLayoutProps {
  meta: LessonMeta;
  children: React.ReactNode;
}

/**
 * `app/lessons/[lessonId]/layout.tsx`'s chrome, per ARCHITECTURE.md §3: agenda rail,
 * checklist, prev/next. Deliberately does not know about `?mode=` — that's `page.tsx`'s
 * concern (via `ModeSwitcher`/`useLessonMode`) so this layout, and the embeds mounted
 * inside `children`, are never remounted by a mode change.
 */
export function LessonLayout({ meta, children }: LessonLayoutProps) {
  const { previous, next } = getAdjacentLessons(meta.id);
  const checklistItems = getChecklistItems(meta);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="info">Lesson {meta.number} of 5</Badge>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">{meta.title}</h1>
        </div>
        <Suspense fallback={<div className="h-9 w-40 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />}>
          <ModeSwitcher />
        </Suspense>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <main>{children}</main>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <AgendaTimer lessonId={meta.id} segments={meta.agenda} totalMinutes={meta.totalMinutes} />
          <ProgressChecklist lessonId={meta.id} items={checklistItems} />
        </aside>
      </div>

      <nav className="mt-10 flex items-center justify-between border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
        {previous ? (
          <Link href={`/lessons/${previous.id}`} className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100">
            ← Lesson {previous.number}: {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/lessons/${next.id}`} className="text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100">
            Lesson {next.number}: {next.title} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
