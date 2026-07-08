import type { LessonMeta } from "@/lib/types";

/**
 * Structural + AI-context metadata for Lesson 2, ported from the real, reviewed source doc
 * `docs/drafts/lessons/lesson-2.md` (§Overview, §Session Agenda, §Segment Details,
 * §Reference Links). `sections` mirrors the actual headings in `lecture.mdx` /
 * `practice.mdx` in order, with `taughtConcepts` cumulative *within this lesson only* (a
 * later section's list includes everything taught earlier in Lesson 2, per
 * ARCHITECTURE.md §5) — Lesson 1 concepts (subsystems, commands, controller binding) are
 * prerequisites, not re-listed here.
 */
export const meta: LessonMeta = {
  id: "02-closed-loop-control",
  number: 2,
  title: "Closed-Loop Control",
  summary:
    "Takes the bare drivetrain/arm subsystem from Lesson 1 — already a CAN-based CTRE " +
    "TalonFX — and makes it move precisely: PID velocity and position control, then CTRE " +
    "Motion Magic trapezoidal profiling, using the TalonFX's Phoenix 6 API on a simulated " +
    "mechanism.",
  objectives: [
    "Explain what a PID controller computes each loop iteration (P/I/D terms from a setpoint and measured value) and describe, in plain language, what increasing each gain does to the response.",
    "Tune a velocity control loop and a position control loop on a simulated mechanism by hand, recognizing oscillation (P/D too high or low), steady-state error (needs I or better feedforward), and overshoot.",
    "Configure and command CTRE Motion Magic (trapezoidal profile: cruise velocity, acceleration, jerk) on a TalonFX, and explain why it's preferable to raw position PID for most mechanisms.",
    "Use the CTRE TalonFX Phoenix 6 API (Slot0Configs + VelocityVoltage/MotionMagicVoltage control requests) to configure gains and command a closed-loop setpoint.",
    "Add feedforward (SimpleMotorFeedforward/ArmFeedforward or the TalonFX's native kG/kS/kV terms) to reduce reliance on integral gain.",
  ],
  prerequisites: [
    'Lesson 1 - "Subsystems and Commands" (the subsystem/command pattern and periodic loop).',
    'Lesson 1 - "Basic Input" (triggering commands from a controller button, used here to trigger "go to setpoint" commands).',
  ],
  totalMinutes: 165,
  agenda: [
    { id: "2.1", label: "Welcome back + why open-loop isn't enough", minutes: 10, type: "lecture" },
    { id: "2.2", label: "PID intuition from first principles", minutes: 25, type: "lecture" },
    { id: "2.3", label: "Live demo: tuning a velocity loop in simulation", minutes: 20, type: "demo" },
    { id: "2.4", label: "Hands-on: tune your own velocity loop", minutes: 25, type: "hands-on" },
    { id: "2.5", label: "Break", minutes: 10, type: "break" },
    { id: "2.6", label: "Position control + the overshoot problem", minutes: 15, type: "lecture" },
    { id: "2.7", label: "Motion Magic: motion profiling without the math", minutes: 20, type: "lecture" },
    { id: "2.8", label: "Live demo: Motion Magic on a simulated arm", minutes: 15, type: "demo" },
    { id: "2.9", label: "Hands-on: implement Motion Magic position control", minutes: 30, type: "hands-on" },
    { id: "2.10", label: "Checkpoint: review the CTRE closed-loop API surface", minutes: 10, type: "break" },
    { id: "2.11", label: "Wrap-up + preview of Lesson 3", minutes: 5, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-2-velocity-loop",
      title: "Tune your own velocity loop",
      summary:
        "Add setVelocity(rps) using the TalonFX's VelocityVoltage control request, expose " +
        "live-tunable kP/kI/kD via SmartDashboard/Preferences, bind it to a controller " +
        "button, and tune kP (then kD) until the mechanism reaches and holds target " +
        "velocity within ~0.5s without visible oscillation.",
    },
    {
      id: "ex-2-motion-magic-position",
      title: "Implement Motion Magic position control",
      summary:
        "Add setPosition(targetRotations) using CTRE Motion Magic (MotionMagicVoltage), " +
        "configure cruise velocity/acceleration/jerk as tunable numbers, add a gravity " +
        "feedforward term for arm mechanisms, and bind two buttons to two target positions " +
        "with smooth, non-oscillating transitions.",
    },
  ],
  sections: [
    {
      id: "lecture-open-loop-limits",
      title: "Welcome back + why open-loop isn't enough",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
        ],
        taughtSnippetSummaries: [
          "Lesson 1's setOutput(percent) recap as the open-loop baseline being extended today.",
        ],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/pidcontroller.html",
        ],
      },
    },
    {
      id: "lecture-pid-intuition",
      title: "PID intuition from first principles",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic (raise P to oscillation, back off, add D, add I only if needed)",
          "velocity control vs. position control",
          "feedforward (introductory)",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/pidcontroller.html",
        ],
      },
    },
    {
      id: "lecture-demo-velocity-tuning",
      title: "Demo: tuning a velocity loop in simulation",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units (RPM vs. rotations-per-second vs. native ticks/100ms)",
        ],
        taughtSnippetSummaries: [
          "DriveSubsystem-velocity-ctre.java: TalonFX Slot0Configs setup + setVelocity(rps) via VelocityVoltage.",
        ],
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/2024-alpha/docs/api-reference/device-specific/talonfx/closed-loop-requests.html",
        ],
      },
    },
    {
      id: "lecture-position-control-overshoot",
      title: "Position control + the overshoot problem",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/pidcontroller.html",
        ],
      },
    },
    {
      id: "lecture-motion-magic",
      title: "Motion Magic: motion profiling without the math",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile (vendor-neutral equivalent)",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/profiled-pidcontroller.html",
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/trapezoidal-profiles.html",
          "https://v6.docs.ctr-electronics.com/en/2025/docs/api-reference/device-specific/talonfx/motion-magic.html",
        ],
      },
    },
    {
      id: "lecture-demo-motion-magic",
      title: "Demo: Motion Magic on a simulated arm",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile",
          "MotionMagicConfigs",
          "MotionMagicVoltage control request",
        ],
        taughtSnippetSummaries: [
          "ArmSubsystem-motionmagic-ctre.java: MotionMagicConfigs (cruise/accel/jerk) + kG + setPosition(rotations) via MotionMagicVoltage.",
        ],
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/2025/docs/api-reference/device-specific/talonfx/motion-magic.html",
        ],
      },
    },
    {
      id: "lecture-ctre-api-checkpoint",
      title: "Checkpoint: review the CTRE closed-loop API surface",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile",
          "MotionMagicConfigs",
          "MotionMagicVoltage control request",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/2024-alpha/docs/api-reference/device-specific/talonfx/closed-loop-requests.html",
        ],
      },
    },
    {
      id: "lecture-wrapup",
      title: "Wrap-up + preview of Lesson 3",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile",
          "MotionMagicConfigs",
          "MotionMagicVoltage control request",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [],
      },
    },
    {
      id: "practice-velocity-loop",
      title: "Exercise: tune your own velocity loop",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
        ],
        taughtSnippetSummaries: [
          "DriveSubsystem-velocity-ctre.java: TalonFX Slot0Configs setup + setVelocity(rps) via VelocityVoltage.",
        ],
        exerciseSummary:
          "Add setVelocity(rps) using the TalonFX's VelocityVoltage control request, expose " +
          "live-tunable kP/kI/kD via SmartDashboard/Preferences, bind it to a controller " +
          "button, and tune kP (then kD) until the mechanism reaches and holds target " +
          "velocity within ~0.5s, within a self-chosen tolerance (e.g. +/-5%), without " +
          "visible oscillation.",
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/2024-alpha/docs/api-reference/device-specific/talonfx/closed-loop-requests.html",
        ],
      },
    },
    {
      id: "practice-motion-magic-position",
      title: "Exercise: implement Motion Magic position control",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile",
          "MotionMagicConfigs",
          "MotionMagicVoltage control request",
        ],
        taughtSnippetSummaries: [
          "ArmSubsystem-motionmagic-ctre.java: MotionMagicConfigs (cruise/accel/jerk) + kG + setPosition(rotations) via MotionMagicVoltage.",
        ],
        exerciseSummary:
          "Add setPosition(targetRotations) using CTRE Motion Magic (MotionMagicVoltage), " +
          "configure cruise velocity/acceleration/jerk as tunable dashboard numbers, add a " +
          "gravity feedforward term for arm mechanisms, and bind two buttons to two target " +
          "positions (e.g. stow/score) with smooth, non-oscillating transitions in " +
          "simulation.",
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/2025/docs/api-reference/device-specific/talonfx/motion-magic.html",
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/profile-subsystems-commands.html",
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/profilepid-subsystems-commands.html",
        ],
      },
    },
    {
      id: "practice-common-pitfalls",
      title: "Common Pitfalls",
      mode: "practice",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "open-loop control",
          "closed-loop control",
          "feedback loop",
          "proportional (P) term",
          "integral (I) term",
          "derivative (D) term",
          "integral windup",
          "PID tuning heuristic",
          "velocity control vs. position control",
          "feedforward (introductory)",
          "CTRE Slot0Configs / VelocityVoltage control request",
          "control request units",
          "position control overshoot",
          "gravity/static feedforward (kG)",
          "ArmFeedforward",
          "trapezoidal motion profile",
          "Motion Magic (CTRE)",
          "cruise velocity / acceleration / jerk",
          "ProfiledPIDController / TrapezoidProfile",
          "MotionMagicConfigs",
          "MotionMagicVoltage control request",
        ],
        taughtSnippetSummaries: [],
        docsLinks: [],
      },
    },
  ],
};

export default meta;
