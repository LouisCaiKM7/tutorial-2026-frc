"use client";

import * as React from "react";
import { useLessonMode } from "@/components/lesson/ModeSwitcher";
import { LessonToc } from "@/components/content/LessonToc";
import { WpilibWorkbench } from "@/components/embeds/WpilibWorkbench";
import { AiAssistantPanel } from "@/components/embeds/AiAssistantPanel";
import { lessonContent } from "@/lib/lesson-content";
import { useStudentId } from "@/lib/student-id";
import type { LessonMeta } from "@/lib/types";

const LECTURE_CONTAINER_ID = "lesson-lecture-content";
const PRACTICE_CONTAINER_ID = "lesson-practice-content";

/**
 * Renders lecture or practice content for a lesson based on `?mode=` (ARCHITECTURE.md §3).
 *
 * Lecture content mounts/unmounts freely with the mode toggle — it holds no state worth
 * preserving. The practice pane (and both embeds inside it) is lazy-mounted the first time
 * the mentor switches into practice mode, then stays mounted for the rest of the session
 * (visibility toggled via CSS, not conditional rendering) so that switching back to lecture
 * mode and returning to practice never tears down `WpilibWorkbench`'s container connection
 * or `AiAssistantPanel`'s chat state — the exact failure mode ARCHITECTURE.md §3 calls out
 * for a route-per-mode design, guarded against here too even though this is same-route.
 */
export function LessonContentClient({ meta }: { meta: LessonMeta }) {
  const mode = useLessonMode();
  const studentId = useStudentId();
  const [practiceMounted, setPracticeMounted] = React.useState(mode === "practice");

  React.useEffect(() => {
    if (mode === "practice") setPracticeMounted(true);
  }, [mode]);

  const content = lessonContent[meta.id];
  if (!content) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">
        No MDX content registered in lib/lesson-content.ts for lesson &quot;{meta.id}&quot;.
      </p>
    );
  }

  const { Lecture, Practice } = content;
  const practiceSection = meta.sections.find((s) => s.mode === "practice");

  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_12rem]">
      <div className="min-w-0">
        {mode === "lecture" ? (
          <article id={LECTURE_CONTAINER_ID}>
            <Lecture />
          </article>
        ) : null}

        {practiceMounted ? (
          <article
            id={PRACTICE_CONTAINER_ID}
            className={mode === "practice" ? "block" : "hidden"}
          >
            <Practice />

            <div className="mt-8 space-y-6">
              {studentId ? (
                <WpilibWorkbench lessonId={meta.id} studentId={studentId} mode="editor+sim" />
              ) : (
                <div className="flex min-h-[420px] items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  Loading your workbench…
                </div>
              )}
              <AiAssistantPanel
                lessonId={meta.id}
                sectionId={practiceSection?.id ?? meta.sections[0]?.id ?? "unknown-section"}
                suggestionChips={[
                  { label: "What does this error mean?", prompt: "Explain this compiler error in my code." },
                  { label: "Give me a hint", prompt: "I'm stuck on this exercise — give me a hint, not the answer." },
                ]}
              />
            </div>
          </article>
        ) : null}
      </div>

      <LessonToc
        containerId={mode === "practice" ? PRACTICE_CONTAINER_ID : LECTURE_CONTAINER_ID}
        className="hidden xl:block"
      />
    </div>
  );
}
