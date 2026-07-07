import type { LessonMeta } from "@/lib/types";

/**
 * Placeholder structural metadata for Lesson 4.
 *
 * NOTE — folder-name/content mismatch, flagged to the main agent rather than silently
 * resolved: ARCHITECTURE.md §6 names this folder `04-autonomous-vision`, but
 * `docs/drafts/curriculum-plan.md` (the authoritative curriculum source) makes Lesson 4
 * "Autonomous routines & path planning with PathPlannerLib" and Lesson 5 "Vision-based
 * targeting ... and pose estimation" — i.e. "vision" belongs to Lesson 5, not 4. This
 * file's `title`/`objectives`/content are for the *actual* Lesson 4 topic (autonomous +
 * PathPlannerLib) per the curriculum plan; only the on-disk folder name follows
 * ARCHITECTURE.md §6 literally. See the scaffold's final report for the same flag.
 */
export const meta: LessonMeta = {
  id: "04-autonomous-vision",
  number: 4,
  title: "Autonomous Routines & Path Planning",
  summary:
    "The first payoff of the stack: uses command-based structure (Lesson 1), closed-loop " +
    "drivetrain control (Lesson 2), and an IO-abstracted, simulation-testable drivetrain " +
    "(Lesson 3) to build autonomous routines with PathPlannerLib — path following as PID/" +
    "Motion-Magic-style control with a trajectory-sampled setpoint instead of a human.",
  objectives: [
    // TODO(lesson-4 coding agent): expand/replace from docs/drafts/lessons/lesson-4.md Overview.
    "Build and tune autonomous routines using PathPlannerLib, including on-the-fly path following.",
    "Choose between pre-planned autos and pathfinding for a given scenario.",
    "Use AutoBuilder and named commands to wire autonomous routines to a command-based robot project.",
  ],
  prerequisites: [
    "Lesson 1 - Command-based structure.",
    "Lesson 2 - Closed-loop drivetrain control.",
    "Lesson 3 - IO-abstracted, simulation-testable drivetrain.",
  ],
  totalMinutes: 165,
  // TODO(lesson-4 coding agent): replace with the real timed agenda from
  // docs/drafts/lessons/lesson-4.md Session Agenda table.
  agenda: [
    { id: "4.1", label: "Lecture: holonomic vs. differential path following", minutes: 30, type: "lecture" },
    { id: "4.2", label: "Demo: PathPlannerLib GUI + AutoBuilder", minutes: 30, type: "demo" },
    { id: "4.3", label: "Break", minutes: 10, type: "break" },
    { id: "4.4", label: "Hands-on: author and run a simulated autonomous path", minutes: 65, type: "hands-on" },
    { id: "4.5", label: "Wrap-up, Q&A, preview of Lesson 5", minutes: 30, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-4-autobuilder-path",
      title: "Author a simulated autonomous path",
      summary: "TODO: port from docs/drafts/lessons/lesson-4.md.",
    },
  ],
  sections: [
    {
      id: "lecture-path-planning",
      title: "Path following as control with a trajectory setpoint",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        // TODO(lesson-4 coding agent): fill in once lecture.mdx is ported.
        taughtConcepts: ["PathPlannerLib", "AutoBuilder", "trajectory following"],
      },
    },
    {
      id: "practice-autobuilder",
      title: "Build a simulated autonomous routine",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: ["PathPlannerLib", "named commands"],
        exerciseSummary: "TODO: port from docs/drafts/lessons/lesson-4.md.",
      },
    },
  ],
};

export default meta;
