import type { LessonMeta } from "./types";

import { meta as lesson01 } from "@/content/lessons/01-wpilib-structure/meta";
import { meta as lesson02 } from "@/content/lessons/02-closed-loop-control/meta";
import { meta as lesson03 } from "@/content/lessons/03-io-hal-architecture/meta";
import { meta as lesson04 } from "@/content/lessons/04-autonomous-path-planning/meta";
import { meta as lesson05 } from "@/content/lessons/05-vision-pose-estimation/meta";

/** Registry of all 5 lessons, ordered by lesson number. Single source of truth for routing,
 * the lesson index, and prev/next navigation in `LessonLayout`. */
export const lessons: LessonMeta[] = [lesson01, lesson02, lesson03, lesson04, lesson05];

export function getAllLessons(): LessonMeta[] {
  return lessons;
}

export function getLessonMeta(lessonId: string): LessonMeta | undefined {
  return lessons.find((lesson) => lesson.id === lessonId);
}

export function getAdjacentLessons(lessonId: string): {
  previous: LessonMeta | undefined;
  next: LessonMeta | undefined;
} {
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index === -1) return { previous: undefined, next: undefined };
  return {
    previous: index > 0 ? lessons[index - 1] : undefined,
    next: index < lessons.length - 1 ? lessons[index + 1] : undefined,
  };
}

/** All checklist-able items for a lesson (agenda segments + exercises), used by ProgressChecklist. */
export function getChecklistItems(meta: LessonMeta): { id: string; label: string }[] {
  return [
    ...meta.agenda
      .filter((segment) => segment.type !== "break")
      .map((segment) => ({ id: segment.id, label: segment.label })),
    ...meta.exercises.map((exercise) => ({ id: exercise.id, label: exercise.title })),
  ];
}
