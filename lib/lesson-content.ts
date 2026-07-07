import type { ComponentType } from "react";

import Lecture01 from "@/content/lessons/01-wpilib-structure/lecture.mdx";
import Practice01 from "@/content/lessons/01-wpilib-structure/practice.mdx";
import Lecture02 from "@/content/lessons/02-closed-loop-control/lecture.mdx";
import Practice02 from "@/content/lessons/02-closed-loop-control/practice.mdx";
import Lecture03 from "@/content/lessons/03-io-hal-architecture/lecture.mdx";
import Practice03 from "@/content/lessons/03-io-hal-architecture/practice.mdx";
import Lecture04 from "@/content/lessons/04-autonomous-path-planning/lecture.mdx";
import Practice04 from "@/content/lessons/04-autonomous-path-planning/practice.mdx";
import Lecture05 from "@/content/lessons/05-vision-pose-estimation/lecture.mdx";
import Practice05 from "@/content/lessons/05-vision-pose-estimation/practice.mdx";

interface LessonContentModules {
  Lecture: ComponentType;
  Practice: ComponentType;
}

/**
 * Static lookup from lessonId to its compiled MDX modules. A small, fixed set of 5 lessons
 * makes a plain lookup table simpler and more type-safe than a dynamic `import()` keyed off
 * a runtime string — every entry is a real, statically-analyzable import, so a typo/missing
 * file fails at build time rather than 404-ing at request time.
 */
export const lessonContent: Record<string, LessonContentModules> = {
  "01-wpilib-structure": { Lecture: Lecture01, Practice: Practice01 },
  "02-closed-loop-control": { Lecture: Lecture02, Practice: Practice02 },
  "03-io-hal-architecture": { Lecture: Lecture03, Practice: Practice03 },
  "04-autonomous-path-planning": { Lecture: Lecture04, Practice: Practice04 },
  "05-vision-pose-estimation": { Lecture: Lecture05, Practice: Practice05 },
};
