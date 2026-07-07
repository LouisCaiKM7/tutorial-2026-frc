import type { LessonMeta } from "@/lib/types";

/**
 * Placeholder structural metadata for Lesson 3. See the note in
 * `content/lessons/02-closed-loop-control/meta.ts` — same caveat applies here: title/
 * objectives from `docs/drafts/curriculum-plan.md`, agenda is a placeholder shape pending
 * the Lesson 3 coding agent porting `docs/drafts/lessons/lesson-3.md`.
 */
export const meta: LessonMeta = {
  id: "03-io-hal-architecture",
  number: 3,
  title: "IO/HAL Architecture & Whole-Robot Structure",
  summary:
    "Steps back from a single subsystem to the whole robot: the IO interface + real/sim/" +
    "replay implementation pattern (AdvantageKit-style) that lets Lesson 2's closed-loop " +
    "subsystems be tested in simulation and swapped between hardware and sim/replay " +
    "without touching command logic — the architectural backbone for Lessons 4-5.",
  objectives: [
    // TODO(lesson-3 coding agent): expand/replace from docs/drafts/lessons/lesson-3.md Overview.
    "Structure a whole competitive robot codebase using an IO/HAL abstraction layer (interface + real/sim/replay implementations).",
    "Organize multiple subsystems with centralized constants and a simulation-first workflow.",
    "Refactor a subsystem with direct hardware calls into the IO pattern without changing command logic.",
  ],
  prerequisites: [
    "Lesson 1 - Subsystems, Commands.",
    "Lesson 2 - Closed-loop control (the subsystems being refactored use PID/Motion Magic).",
  ],
  totalMinutes: 165,
  // TODO(lesson-3 coding agent): replace with the real timed agenda from
  // docs/drafts/lessons/lesson-3.md Session Agenda table.
  agenda: [
    { id: "3.1", label: "Lecture: the IO/HAL abstraction pattern", minutes: 30, type: "lecture" },
    { id: "3.2", label: "Demo: refactoring a subsystem into IO + real/sim implementations", minutes: 30, type: "demo" },
    { id: "3.3", label: "Break", minutes: 10, type: "break" },
    { id: "3.4", label: "Hands-on: refactor the provided multi-subsystem project", minutes: 65, type: "hands-on" },
    { id: "3.5", label: "Wrap-up, Q&A, preview of Lesson 4", minutes: 30, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-3-io-refactor",
      title: "Refactor a subsystem into the IO pattern",
      summary: "TODO: port from docs/drafts/lessons/lesson-3.md.",
    },
  ],
  sections: [
    {
      id: "lecture-io-pattern",
      title: "The IO interface pattern",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        // TODO(lesson-3 coding agent): fill in once lecture.mdx is ported.
        taughtConcepts: ["IO interface", "real/sim/replay implementations", "dependency injection"],
      },
    },
    {
      id: "practice-io-refactor",
      title: "Refactor into IO-abstracted subsystems",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: ["IO interface", "simulation-first workflow"],
        exerciseSummary: "TODO: port from docs/drafts/lessons/lesson-3.md.",
      },
    },
  ],
};

export default meta;
