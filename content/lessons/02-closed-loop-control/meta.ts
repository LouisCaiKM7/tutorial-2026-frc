import type { LessonMeta } from "@/lib/types";

/**
 * Placeholder structural metadata for Lesson 2. Title/objectives are drawn from
 * `docs/drafts/curriculum-plan.md` §1/§2; the full timed agenda, segment details, and
 * exercises are NOT ported here (that's the Lesson 2 coding agent's job, from
 * `docs/drafts/lessons/lesson-2.md`) — the agenda below is a placeholder shape only,
 * sized to a typical 165-minute session so `AgendaTimer` has something real to render.
 */
export const meta: LessonMeta = {
  id: "02-closed-loop-control",
  number: 2,
  title: "Closed-Loop Control",
  summary:
    "Takes the bare drivetrain subsystem from Lesson 1 and makes it move precisely: PID " +
    "velocity/position control and CTRE Motion Magic trapezoidal profiling, using both " +
    "REV and CTRE motor controller APIs on a simulated mechanism.",
  objectives: [
    // TODO(lesson-2 coding agent): expand/replace from docs/drafts/lessons/lesson-2.md Overview.
    "Explain, tune, and apply PID control to velocity and position control problems on a simulated mechanism.",
    "Apply CTRE Motion Magic trapezoidal profiling as an alternative to hand-tuned PID for motion control.",
    "Use both REV and CTRE motor controller APIs for closed-loop control.",
  ],
  prerequisites: [
    "Lesson 1 - Subsystems, Commands, default commands (this lesson extends the Lesson 1 DriveSubsystem).",
  ],
  totalMinutes: 165,
  // TODO(lesson-2 coding agent): replace with the real timed agenda from
  // docs/drafts/lessons/lesson-2.md Session Agenda table.
  agenda: [
    { id: "2.1", label: "Lecture: what PID solves and why", minutes: 30, type: "lecture" },
    { id: "2.2", label: "Demo: tuning PID on a simulated mechanism", minutes: 25, type: "demo" },
    { id: "2.3", label: "Break", minutes: 10, type: "break" },
    { id: "2.4", label: "Hands-on: apply closed-loop control to your drivetrain", minutes: 60, type: "hands-on" },
    { id: "2.5", label: "Demo: CTRE Motion Magic profiling", minutes: 25, type: "demo" },
    { id: "2.6", label: "Wrap-up, Q&A, preview of Lesson 3", minutes: 15, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-2-pid-velocity",
      title: "Tune a PID velocity controller",
      summary: "TODO: port from docs/drafts/lessons/lesson-2.md.",
    },
  ],
  sections: [
    {
      id: "lecture-pid-intro",
      title: "Why closed-loop control",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        // TODO(lesson-2 coding agent): fill in once lecture.mdx is ported.
        taughtConcepts: ["PID control", "setpoint", "error term"],
      },
    },
    {
      id: "practice-pid-tuning",
      title: "Apply closed-loop control to the drivetrain",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: ["PID control", "REV/CTRE closed-loop APIs"],
        exerciseSummary: "TODO: port from docs/drafts/lessons/lesson-2.md.",
      },
    },
  ],
};

export default meta;
