import { getLessonMeta } from "@/lib/lessons";
import type { PromptContext } from "./system-prompt";

/**
 * Resolves the real `SectionAiContext` (lib/types.ts) for a given (lessonId, sectionId[,
 * exerciseId]) against the actual lesson registry (lib/lessons.ts), per
 * docs/drafts/ai-assistant.md §2.2 / §4.3.
 *
 * Two distinct "not found" cases, handled differently by the route handler:
 *  - `lessonId` doesn't match any known lesson at all — that's a malformed request (the
 *    client only ever sends IDs sourced from this same app's own routing), so the caller
 *    should treat this as a 400.
 *  - `lessonId` is known but `sectionId` doesn't match any section in that lesson's
 *    `meta.sections` (e.g. content porting is still in progress for that section) — this is
 *    the "degrade gracefully" case from §2.2: fall back to a generic system prompt rather
 *    than failing the whole chat request.
 */
export type ResolveResult =
  | { status: "ok"; context: PromptContext }
  | { status: "unknown_lesson" }
  | { status: "unknown_section" };

export function resolveSectionContext(
  lessonId: string,
  sectionId: string,
  exerciseId?: string,
): ResolveResult {
  const lesson = getLessonMeta(lessonId);
  if (!lesson) return { status: "unknown_lesson" };

  const section = lesson.sections.find((s) => s.id === sectionId);
  if (!section) return { status: "unknown_section" };

  const exercise = exerciseId ? lesson.exercises.find((e) => e.id === exerciseId) : undefined;

  return {
    status: "ok",
    context: {
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      sectionId: section.id,
      sectionTitle: section.title,
      aiContext: section.aiContext,
      exerciseSummary: exercise?.summary,
    },
  };
}
