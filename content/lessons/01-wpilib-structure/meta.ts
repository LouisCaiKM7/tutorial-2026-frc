import type { LessonMeta } from "@/lib/types";

/**
 * Structural metadata for Lesson 1. Objectives/agenda below are ported from the real,
 * reviewed source doc `docs/drafts/lessons/lesson-1.md` (§Overview, §Session Agenda) since
 * that data is short, structural, and exactly what this file is for. The lecture/practice
 * *content* (talking points, full code snippets, diagrams) is intentionally NOT ported here
 * — that is the Lesson 1 coding agent's job, into `lecture.mdx` / `practice.mdx`.
 */
export const meta: LessonMeta = {
  id: "01-wpilib-structure",
  number: 1,
  title: "General Structure of WPILib Code",
  summary:
    "Students create a brand-new WPILib command-based Java project from scratch, tour its " +
    "generated anatomy, and build their first Subsystem + Command (a simple two-motor " +
    "drivetrain) wired to an Xbox controller and verified in simulation.",
  objectives: [
    "Create a new WPILib command-based Java project from scratch using the WPILib VS Code extension.",
    "Identify and explain the role of each generated file/class: Main, Robot, RobotContainer, Constants, and build.gradle.",
    "Explain the difference between the raw TimedRobot iterative model and the command-based framework built on top of it.",
    "Explain what a Subsystem is (hardware ownership + resource locking) and what a Command is (start/execute/end/isFinished), and how the CommandScheduler connects them.",
    "Write a simple subsystem class and a command that uses it, including a default command.",
    "Instantiate a CommandXboxController, read joystick axes, and bind a button to a command via Trigger.",
    "Deploy/run the code in the WPILib simulator and verify the robot subsystem responds to simulated joystick input.",
  ],
  prerequisites: [
    "None — this is Lesson 1 of 5. Assumes solid general Java/OOP fundamentals only.",
  ],
  totalMinutes: 165,
  agenda: [
    { id: "1.1", label: 'Welcome & the big picture: what is "robot code"?', minutes: 15, type: "lecture" },
    { id: "1.2", label: "Command-based architecture: TimedRobot vs. command-based", minutes: 20, type: "lecture" },
    { id: "1.3", label: "Creating a new project live via the WPILib VS Code extension", minutes: 15, type: "demo" },
    { id: "1.4", label: "Students create their own project & tour the anatomy", minutes: 20, type: "hands-on" },
    { id: "1.5", label: "Break", minutes: 10, type: "break" },
    { id: "1.6", label: "Building a Subsystem + Command together (drivetrain)", minutes: 20, type: "demo" },
    { id: "1.7", label: "Students write their own subsystem + command", minutes: 25, type: "hands-on" },
    { id: "1.8", label: "Controller input & binding commands to triggers", minutes: 15, type: "demo" },
    { id: "1.9", label: "Wire the controller, deploy to simulator, verify", minutes: 20, type: "hands-on" },
    { id: "1.10", label: "Wrap-up, Q&A, preview of Lesson 2", minutes: 5, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-1-project-tour",
      title: "Create project & tour the anatomy",
      summary: "Create a Command Robot template project and identify Main/Robot/RobotContainer/Constants.",
    },
    {
      id: "ex-1-drivetrain",
      title: "Build a DriveSubsystem + ArcadeDriveCommand",
      summary: "Write a two-motor drivetrain subsystem and a command that drives it, with a default command registered.",
    },
    {
      id: "ex-1-controller-sim",
      title: "Wire the controller & verify in simulator",
      summary: "Bind CommandXboxController axes/buttons and confirm motor output responds in the Sim GUI.",
    },
  ],
  sections: [
    {
      id: "lecture-command-based-intro",
      title: "TimedRobot vs. command-based",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        // TODO(lesson-1 coding agent): expand once lecture.mdx content is ported from
        // docs/drafts/lessons/lesson-1.md Segments 1.1-1.2.
        taughtConcepts: ["TimedRobot periodic loop", "Subsystem", "Command", "CommandScheduler"],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/what-is-command-based.html",
        ],
      },
    },
    {
      id: "practice-drivetrain-command",
      title: "Build the drivetrain subsystem & command",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        // TODO(lesson-1 coding agent): fill in from lecture.mdx once ported; keep in sync
        // with taughtConcepts above so the AI assistant never references un-taught material.
        taughtConcepts: ["Subsystem", "Command", "addRequirements", "default command"],
        exerciseSummary:
          "Write DriveSubsystem (two PWMSparkMax motors, arcadeDrive method) and " +
          "ArcadeDriveCommand (requires DriveSubsystem, isFinished() returns false).",
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/subsystems.html",
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/commands.html",
        ],
      },
    },
  ],
};

export default meta;
