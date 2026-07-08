import type { LessonMeta } from "@/lib/types";

/**
 * Structural + AI-context metadata for Lesson 3, ported from the real, reviewed source
 * doc `docs/drafts/lessons/lesson-3.md` (§Overview, §Session Agenda, §Segment Details).
 * Lecture/practice content itself lives in `lecture.mdx` / `practice.mdx`; this file
 * captures the timed agenda, objectives, exercises, and per-section `SectionAiContext`
 * (ARCHITECTURE.md §5) that scopes the AI assistant to concepts already taught within
 * this lesson.
 */
export const meta: LessonMeta = {
  id: "03-io-hal-architecture",
  number: 3,
  title: "IO Structure and Whole-Robot Programming",
  summary:
    "Steps back from tuning a single mechanism to structuring an entire competitive " +
    "robot codebase using the IO/HAL pattern popularized by FRC 6328's AdvantageKit: " +
    "every subsystem talks to hardware only through a small interface, an @AutoLog " +
    "inputs struct refreshed once per loop, and real (CTRE Phoenix 6 TalonFX) / sim " +
    "(and optionally replay) implementations. Students refactor the Lesson 2 " +
    "closed-loop subsystem into this pattern, then apply it to a second subsystem " +
    "while organizing whole-robot Constants and shared state.",
  objectives: [
    "Explain, in their own words, why direct hardware calls inside a subsystem make simulation and testing hard, and what problem the IO pattern solves.",
    "Write an XyzIO interface with an @AutoLog-annotated XyzIOInputs class and an updateInputs(XyzIOInputs inputs) method.",
    "Implement a real IO class that wraps a CTRE Phoenix 6 TalonFX and populates the inputs object each cycle from its StatusSignals.",
    "Implement a sim IO class that wraps a WPILib physics sim class (DCMotorSim, FlywheelSim, or DifferentialDrivetrainSim) and populates the same inputs object.",
    "Refactor an existing subsystem (from a Lesson-2-style direct-hardware-call implementation) to depend on the IO interface instead of a concrete hardware class, with hardware vs. sim selected once, centrally, based on RobotBase.isReal().",
    "Organize a multi-subsystem project's Constants (per-subsystem nested classes or separate files) and explain what robot-wide state (e.g. an enum-based RobotState or superstructure state) is for and when to reach for it.",
    "Run the refactored project in simulation (WPILib: Simulate Robot Code) and observe the mechanism responding to commands with no physical robot attached.",
  ],
  prerequisites: [
    "Lesson 1 - Subsystems and RobotContainer: the Subsystem/Command split and where subsystems are instantiated and wired up.",
    "Lesson 2 - Velocity/Position Control: a working closed-loop subsystem (PID and/or Motion Magic) making direct TalonFX API calls; this lesson takes that exact subsystem and makes it simulatable.",
    "Lesson 2 - Motor Controller APIs: familiarity with the CTRE Phoenix 6 TalonFX API, since the real IO implementation is a thin wrapper around exactly those calls.",
  ],
  totalMinutes: 165,
  agenda: [
    { id: "3.1", label: "Why direct hardware calls don't scale", minutes: 12, type: "lecture" },
    { id: "3.2", label: "The IO pattern: interface, inputs, updateInputs", minutes: 18, type: "lecture" },
    { id: "3.3", label: "Live demo: refactoring a subsystem to IO", minutes: 18, type: "demo" },
    { id: "3.4", label: "Break", minutes: 10, type: "break" },
    { id: "3.5", label: "Hands-on: write the IO interface + real impl", minutes: 28, type: "hands-on" },
    { id: "3.6", label: "Hands-on: write the sim impl, wire into subsystem", minutes: 28, type: "hands-on" },
    { id: "3.7", label: "Checkpoint: run in simulation", minutes: 8, type: "break" },
    { id: "3.8", label: "Whole-robot structure: Constants, RobotState, multi-subsystem layout", minutes: 18, type: "lecture" },
    { id: "3.9", label: "Hands-on: apply IO pattern to second subsystem + organize Constants", minutes: 20, type: "hands-on" },
    { id: "3.10", label: "Wrap-up, simulation-first philosophy, Q&A", minutes: 5, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-3-io-real-impl",
      title: "Write the IO interface + real implementation",
      summary:
        "Create XyzIO/XyzIOInputs and an XyzIOReal wrapping the vendor motor controller; " +
        "refactor the subsystem to take XyzIO via constructor injection.",
    },
    {
      id: "ex-3-io-sim-impl",
      title: "Write the sim implementation, wire into subsystem",
      summary:
        "Create XyzIOSim backed by a WPILib physics sim class, wire RobotContainer to " +
        "choose real vs. sim via RobotBase.isReal(), and confirm convergence in the Sim GUI.",
    },
    {
      id: "ex-3-second-subsystem-constants",
      title: "Apply the IO pattern to a second subsystem + organize Constants",
      summary:
        "Repeat the IO refactor on a second subsystem and reorganize Constants.java into " +
        "nested per-subsystem static classes; optional stretch goal: a minimal RobotState.",
    },
  ],
  sections: [
    {
      id: "lecture-hardware-calls-dont-scale",
      title: "Why direct hardware calls don't scale",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "Direct hardware calls inside subsystem methods (Lesson 2 style)",
          "Why direct calls block unit testing without a roboRIO or simulated hardware object",
          "Why direct calls force scattered RobotBase.isReal() branches",
          "Why direct calls block logging/replay tooling from having a single chokepoint",
        ],
        docsLinks: [
          "https://docs.advantagekit.org/getting-started/what-is-advantagekit/",
        ],
      },
    },
    {
      id: "lecture-io-interface-inputs-updateinputs",
      title: "The IO pattern: interface, inputs, updateInputs",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "Direct hardware calls inside subsystem methods (Lesson 2 style)",
          "Why direct calls block unit testing without a roboRIO or simulated hardware object",
          "Why direct calls force scattered RobotBase.isReal() branches",
          "Why direct calls block logging/replay tooling from having a single chokepoint",
          "XyzIOInputs data struct (@AutoLog-annotated, plain public fields)",
          "XyzIO interface with default no-op methods",
          "updateInputs(inputs) as the single hardware-read chokepoint",
          "Subsystem reads only from the inputs struct, never raw io calls outside updateInputs",
          "Constructor-injected IO chosen once in RobotContainer",
        ],
        taughtSnippetSummaries: [
          "FlywheelIO.java: interface with an @AutoLog-annotated FlywheelIOInputs nested class and default no-op updateInputs/setVoltage/setVelocity methods.",
        ],
        docsLinks: [
          "https://docs.advantagekit.org/data-flow/recording-inputs/io-interfaces/",
        ],
      },
    },
    {
      id: "demo-refactor-subsystem-to-io",
      title: "Live demo: refactoring a subsystem to IO",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "Direct hardware calls inside subsystem methods (Lesson 2 style)",
          "XyzIOInputs data struct (@AutoLog-annotated, plain public fields)",
          "XyzIO interface with default no-op methods",
          "updateInputs(inputs) as the single hardware-read chokepoint",
          "Constructor-injected IO chosen once in RobotContainer",
          "XyzIOReal wraps a CTRE Phoenix 6 TalonFX and fills inputs from its StatusSignal getters",
          "Pure refactor with no behavior change (before/after parity)",
        ],
        taughtSnippetSummaries: [
          "FlywheelIOReal.java: real implementation wrapping TalonFX, reading getVelocity/getMotorVoltage/getStatorCurrent into inputs.",
          "Flywheel.java before/after diff: subsystem moves from constructing TalonFX directly to taking FlywheelIO via constructor injection.",
        ],
        docsLinks: [
          "https://v6.docs.ctr-electronics.com/en/stable/docs/api-reference/simulation/simulation-intro.html",
        ],
      },
    },
    {
      id: "practice-io-real-impl",
      title: "Write the IO interface + real implementation",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "XyzIOInputs data struct (@AutoLog-annotated, plain public fields)",
          "XyzIO interface with default no-op methods",
          "updateInputs(inputs) as the single hardware-read chokepoint",
          "Constructor-injected IO chosen once in RobotContainer",
          "XyzIOReal wraps a CTRE Phoenix 6 TalonFX and fills inputs from its StatusSignal getters",
        ],
        exerciseSummary:
          "Create the XyzIO interface + XyzIOInputs nested class, an XyzIOReal " +
          "implementation moving existing vendor-object construction/control calls out of " +
          "the subsystem, and update the subsystem + RobotContainer to use constructor " +
          "injection. Success: project builds with zero errors and behavior is unchanged " +
          "from the pre-refactor subsystem; no sim implementation expected yet.",
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/structuring-command-based-project.html",
        ],
      },
    },
    {
      id: "practice-io-sim-impl",
      title: "Write the sim implementation, wire into subsystem",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "XyzIOInputs data struct (@AutoLog-annotated, plain public fields)",
          "XyzIO interface with default no-op methods",
          "updateInputs(inputs) as the single hardware-read chokepoint",
          "XyzIOReal wraps a CTRE Phoenix 6 TalonFX and fills inputs from its StatusSignal getters",
          "XyzIOSim wraps a WPILib physics sim class (FlywheelSim/SingleJointedArmSim/ElevatorSim/DCMotorSim)",
          "sim.update(dt) must run before reading sim getters",
          "RobotBase.isReal() selects real vs. sim implementation once in RobotContainer",
          "Sim needs its own closed-loop control if the real implementation's control lives in vendor hardware",
        ],
        taughtSnippetSummaries: [
          "RobotContainer.java excerpt: ternary on RobotBase.isReal() selecting FlywheelIOReal vs. FlywheelIOSim.",
        ],
        exerciseSummary:
          "Create XyzIOSim backed by the appropriate WPILib physics sim class, call " +
          "sim.update(dt) before reading its getters into inputs, implement setVoltage/" +
          "setVelocity/setPosition to drive the sim object, and wire RobotContainer to pick " +
          "real vs. sim via RobotBase.isReal(). Success: Simulate Robot Code starts cleanly " +
          "and a commanded setpoint converges in the Sim GUI, mirroring Lesson 2's tuned " +
          "closed-loop behavior.",
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/introduction.html",
          "https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/physics-sim.html",
        ],
      },
    },
    {
      id: "checkpoint-run-in-simulation",
      title: "Checkpoint: run in simulation",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "XyzIOSim wraps a WPILib physics sim class (FlywheelSim/SingleJointedArmSim/ElevatorSim/DCMotorSim)",
          "RobotBase.isReal() selects real vs. sim implementation once in RobotContainer",
          "Verifying sim-active path and setpoint convergence in the Sim GUI",
        ],
        exerciseSummary:
          "Mentor-verified checkpoint: sim launches without exceptions, RobotBase.isReal() " +
          "confirms the XyzIOSim path is active, and a commanded setpoint visibly converges " +
          "in the Sim GUI rather than staying flat or diverging.",
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/introduction.html",
        ],
      },
    },
    {
      id: "lecture-whole-robot-structure",
      title: "Whole-robot structure: Constants, RobotState, multi-subsystem layout",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "XyzIO interface with default no-op methods",
          "updateInputs(inputs) as the single hardware-read chokepoint",
          "RobotBase.isReal() selects real vs. sim implementation once in RobotContainer",
          "Constants organized as nested per-subsystem static classes (or per-subsystem files)",
          "Constants are compile-time values, not runtime-tunable dashboard values",
          "RobotState for genuinely shared, cross-subsystem robot-wide state",
          "subsystems/<name>/ package layout containing IO classes + subsystem class",
        ],
        taughtSnippetSummaries: [
          "Constants.java: nested static classes DriveConstants/FlywheelConstants grouping per-subsystem constants.",
          "RobotContainer.java excerpt: constructor selecting FlywheelIOReal vs. FlywheelIOSim via RobotBase.isReal().",
        ],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/organizing-command-based.html",
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/structuring-command-based-project.html",
        ],
      },
    },
    {
      id: "practice-second-subsystem-constants",
      title: "Apply IO pattern to second subsystem + organize Constants",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "XyzIO interface with default no-op methods",
          "XyzIOReal wraps a CTRE Phoenix 6 TalonFX and fills inputs from its StatusSignal getters",
          "XyzIOSim wraps a WPILib physics sim class (FlywheelSim/SingleJointedArmSim/ElevatorSim/DCMotorSim)",
          "RobotBase.isReal() selects real vs. sim implementation once in RobotContainer",
          "Constants organized as nested per-subsystem static classes (or per-subsystem files)",
          "RobotState for genuinely shared, cross-subsystem robot-wide state",
        ],
        exerciseSummary:
          "Repeat the full IO refactor (interface, inputs, real impl, sim impl, " +
          "constructor injection) on the scaffold's second subsystem, then reorganize " +
          "Constants.java into nested per-subsystem static classes and update references " +
          "project-wide. Stretch goal: add a minimal RobotState class with one shared value. " +
          "Success: project builds cleanly, both subsystems select IO via RobotBase.isReal(), " +
          "both respond in simulation, and Constants no longer has one flat namespace.",
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/commandbased/organizing-command-based.html",
        ],
      },
    },
    {
      id: "lecture-wrapup-simulation-first",
      title: "Wrap-up: simulation-first philosophy",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "RobotBase.isReal() selects real vs. sim implementation once in RobotContainer",
          "Simulation-first development philosophy: validate logic in sim before real hardware",
          "IO pattern is plain Java/WPILib; AdvantageKit adds optional logging/replay on top",
        ],
        docsLinks: [
          "https://docs.advantagekit.org/getting-started/template-projects/diff-drive-template/",
          "https://docs.advantagescope.org/",
        ],
      },
    },
  ],
};

export default meta;
