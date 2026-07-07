import type { LessonMeta } from "@/lib/types";

/**
 * Structural metadata for Lesson 4, ported from the real, reviewed source doc
 * `docs/drafts/lessons/lesson-4.md` (§Overview, §Session Agenda, §Segment Details,
 * §Reference Links). `sections` mirrors the real headings in `lecture.mdx`/`practice.mdx`;
 * `taughtConcepts` per section is cumulative *within this lesson only* (does not restate
 * Lessons 1-3 concepts) per ARCHITECTURE.md §5.
 */
export const meta: LessonMeta = {
  id: "04-autonomous-path-planning",
  number: 4,
  title: "Autonomous Routines & Path Planning",
  summary:
    "Students turn the simulation-ready drivetrain from Lesson 3 into a robot that can " +
    "drive itself: install and configure PathPlannerLib, author paths and full autonomous " +
    "routines in the PathPlanner desktop GUI, wire them into robot code via AutoBuilder, " +
    "trigger commands mid-path with named commands and event markers, and add on-the-fly " +
    "pathfinding — all tested and demoed in simulation. The core idea: path following is " +
    "closed-loop control where the setpoint comes from a trajectory sampler instead of a " +
    "human driver, a direct extension of the Lesson 2 PID/Motion Magic work.",
  objectives: [
    "Explain why path following is a closed-loop control problem and identify which part of the stack (trajectory sampler vs. drive controller) is responsible for tracking error.",
    "Author a path and a multi-path autonomous routine in the PathPlanner GUI, including rotation targets, constraints, and event markers.",
    "Configure AutoBuilder correctly for either a holonomic (swerve) or differential drivetrain, wiring it to an existing IO-abstracted drivetrain subsystem.",
    "Load and run a single authored path in code, and verify it tracks correctly in simulation.",
    "Chain multiple paths into a full auto, register named commands, and trigger them from event markers during path following.",
    "Use on-the-fly pathfinding (AutoBuilder.pathfindToPose / pathfindThenFollowPath) and explain when it is preferable to a pre-planned path.",
    "Run and debug an autonomous routine entirely in simulation, using the sim GUI's Field2d display to compare commanded vs. actual pose.",
  ],
  prerequisites: [
    "Lesson 1 - Command-Based Structure (Subsystem, Command, RobotContainer, and binding commands/autonomous selection).",
    "Lesson 2 - Position/Velocity Control (PID and Motion Magic-style closed-loop control; this lesson reuses that intuition where the setpoint now moves continuously along a trajectory).",
    "Lesson 3 - IO Abstraction Pattern (the DriveIO interface and real/sim implementations that make the drivetrain simulation-testable; AutoBuilder is wired directly on top of the subsystem methods this pattern produces).",
  ],
  totalMinutes: 165,
  agenda: [
    { id: "4.1", label: "Welcome & Framing: Autonomous as Closed-Loop Control", minutes: 10, type: "lecture" },
    { id: "4.2", label: "PathPlannerLib GUI Tour", minutes: 20, type: "demo" },
    { id: "4.3", label: "AutoBuilder Configuration: Holonomic vs. Differential", minutes: 20, type: "lecture" },
    { id: "4.4", label: "Install PathPlannerLib & Configure AutoBuilder", minutes: 25, type: "hands-on" },
    { id: "4.5", label: "Break / Checkpoint", minutes: 10, type: "break" },
    { id: "4.6", label: "Following a Single Path", minutes: 15, type: "demo" },
    { id: "4.7", label: "Author & Follow Your First Path in Sim", minutes: 25, type: "hands-on" },
    { id: "4.8", label: "Chaining Autos, Named Commands, Event Markers & Pathfinding", minutes: 20, type: "demo" },
    { id: "4.9", label: "Build a Full Multi-Path Auto with Pathfinding Fallback", minutes: 20, type: "hands-on" },
  ],
  exercises: [
    {
      id: "ex-4-install-autobuilder",
      title: "Install PathPlannerLib & Configure AutoBuilder",
      summary:
        "Install the PathPlannerLib vendor library, create a PathPlanner GUI project matching " +
        "the scaffold's simulated drivetrain, and call AutoBuilder.configure() in the drivetrain " +
        "constructor with the controller matching the scaffold's drivetrain type.",
    },
    {
      id: "ex-4-first-path",
      title: "Author & Follow Your First Path in Sim",
      summary:
        "Author a 2-3 waypoint 'Test Path' in the GUI, load it with PathPlannerPath.fromPathFile " +
        "and AutoBuilder.followPath, and verify the robot's Field2d pose tracks the path shape " +
        "in simulation.",
    },
    {
      id: "ex-4-multipath-auto",
      title: "Build a Full Multi-Path Auto with Pathfinding Fallback",
      summary:
        "Register a named command before building any auto, chain two paths with an event " +
        "marker in the GUI, wire AutoBuilder.buildAutoChooser() to the dashboard, and add a " +
        "pathfindToPose command verified against a navgrid in simulation.",
    },
  ],
  sections: [
    {
      id: "lecture-4-1-closed-loop-framing",
      title: "Welcome & Framing: Autonomous as Closed-Loop Control",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "trajectory sampler produces a moving setpoint each 20ms cycle",
          "pose supplier (getPose()) as the feedback source",
        ],
        docsLinks: [
          "https://docs.wpilib.org/en/stable/docs/software/kinematics-and-odometry/swerve-drive-odometry.html",
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/state-space/state-space-pose-estimators.html",
        ],
      },
    },
    {
      id: "lecture-4-2-gui-tour",
      title: "PathPlannerLib GUI Tour",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "trajectory sampler produces a moving setpoint each 20ms cycle",
          "pose supplier (getPose()) as the feedback source",
          "PathPlanner desktop GUI and deploy/pathplanner/ project layout",
          "waypoints (anchor points) and control points (bezier-style handles)",
          "rotation targets, global constraints, and constraint zones",
          "Autos (chained paths + wait commands + named commands)",
          "event markers (point vs. zoned)",
          "navgrid generation for pathfinding",
        ],
        taughtSnippetSummaries: [
          "Illustrative excerpt of a GUI-exported deploy/pathplanner/settings.json (robot dimensions, module config).",
        ],
        docsLinks: [
          "https://pathplanner.dev/pathplanner-gui.html",
          "https://pathplanner.dev/gui-editing-paths-and-autos.html",
        ],
      },
    },
    {
      id: "lecture-4-3-autobuilder-config",
      title: "AutoBuilder Configuration: Holonomic vs. Differential",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "trajectory sampler produces a moving setpoint each 20ms cycle",
          "pose supplier (getPose()) as the feedback source",
          "PathPlanner desktop GUI and deploy/pathplanner/ project layout",
          "waypoints (anchor points) and control points (bezier-style handles)",
          "rotation targets, global constraints, and constraint zones",
          "Autos (chained paths + wait commands + named commands)",
          "event markers (point vs. zoned)",
          "navgrid generation for pathfinding",
          "AutoBuilder.configure() required arguments",
          "RobotConfig.fromGUISettings()",
          "PPHolonomicDriveController for holonomic (swerve) drivetrains",
          "PPLTVController for differential drivetrains",
          "robot-relative vs. field-relative ChassisSpeeds",
          "alliance-flip BooleanSupplier",
        ],
        taughtSnippetSummaries: [
          "AutoBuilder.configure() for a holonomic drivetrain using PPHolonomicDriveController with separate translation/rotation PID.",
          "AutoBuilder.configure() for a differential drivetrain using PPLTVController, otherwise identical wiring.",
        ],
        docsLinks: [
          "https://pathplanner.dev/pplib-getting-started.html",
          "https://pathplanner.dev/pplib-build-an-auto.html",
        ],
      },
    },
    {
      id: "practice-4-4-install-autobuilder",
      title: "Install PathPlannerLib & Configure AutoBuilder",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "pose supplier (getPose()) as the feedback source",
          "PathPlanner desktop GUI and deploy/pathplanner/ project layout",
          "AutoBuilder.configure() required arguments",
          "RobotConfig.fromGUISettings()",
          "PPHolonomicDriveController for holonomic (swerve) drivetrains",
          "PPLTVController for differential drivetrains",
          "robot-relative vs. field-relative ChassisSpeeds",
          "alliance-flip BooleanSupplier",
          "PathPlannerLib vendor library install via WPILib VS Code extension",
        ],
        exerciseSummary:
          "Install the PathPlannerLib vendordep, create a matching PathPlanner GUI project, and " +
          "wire AutoBuilder.configure() in the drivetrain constructor with the controller " +
          "matching the scaffold's drivetrain type. Success: project compiles, AutoBuilder.configure() " +
          "uses the right controller, and sim boots without a RobotConfig exception.",
        docsLinks: [
          "https://pathplanner.dev/pplib-getting-started.html",
          "https://pathplanner.dev/gui-settings.html",
        ],
      },
    },
    {
      id: "lecture-4-6-follow-single-path",
      title: "Following a Single Path",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "PathPlanner desktop GUI and deploy/pathplanner/ project layout",
          "AutoBuilder.configure() required arguments",
          "RobotConfig.fromGUISettings()",
          "robot-relative vs. field-relative ChassisSpeeds",
          "PathPlannerPath.fromPathFile(name)",
          "AutoBuilder.followPath(path)",
          "Field2d dual-trace tracking (commanded/reference vs. actual pose)",
        ],
        taughtSnippetSummaries: [
          "Loading a path by name with PathPlannerPath.fromPathFile wrapped in try/catch, returned as an AutoBuilder.followPath command.",
        ],
        docsLinks: [
          "https://pathplanner.dev/pplib-follow-a-single-path.html",
          "https://docs.wpilib.org/en/stable/docs/software/dashboards/glass/field2d-widget.html",
        ],
      },
    },
    {
      id: "practice-4-7-first-path",
      title: "Author & Follow Your First Path in Sim",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "PathPlannerPath.fromPathFile(name)",
          "AutoBuilder.followPath(path)",
          "Field2d dual-trace tracking (commanded/reference vs. actual pose)",
          "tuning translation/rotation PID constants to fix tracking error",
        ],
        taughtSnippetSummaries: [
          "Building and registering a Test Path follow command as an autoChooser option.",
        ],
        exerciseSummary:
          "Author a 2-3 waypoint 'Test Path' in the GUI, load and follow it via AutoBuilder, and " +
          "verify the robot's Field2d pose visibly tracks the path shape with reasonable error and " +
          "the auto command ends cleanly with no exceptions.",
        docsLinks: [
          "https://pathplanner.dev/pplib-follow-a-single-path.html",
          "https://docs.wpilib.org/en/stable/docs/software/dashboards/glass/field2d-widget.html",
        ],
      },
    },
    {
      id: "lecture-4-8-chaining-autos",
      title: "Chaining Autos, Named Commands, Event Markers & Pathfinding",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "PathPlannerPath.fromPathFile(name)",
          "AutoBuilder.followPath(path)",
          "NamedCommands.registerCommand(name, command)",
          "named-command registration must happen before any path/auto is built",
          "event markers as Triggers bound to zone start/end",
          "Autos as chained paths + wait commands + named commands exported to deploy/pathplanner/autos/",
          "AutoBuilder.buildAutoChooser()",
          "AutoBuilder.pathfindToPose(targetPose, constraints, goalEndVelocity)",
          "AutoBuilder.pathfindThenFollowPath(path, constraints)",
          "navgrid.json requirement for pathfinding",
        ],
        taughtSnippetSummaries: [
          "Registering a named command ('PrintIntake') before subsystem/auto-chooser construction in RobotContainer.",
          "AutoBuilder.pathfindToPose and AutoBuilder.pathfindThenFollowPath calls with PathConstraints, one-line comment on when to use each.",
        ],
        docsLinks: [
          "https://pathplanner.dev/pplib-named-commands.html",
          "https://pathplanner.dev/pplib-triggers.html",
          "https://pathplanner.dev/pplib-pathfinding.html",
        ],
      },
    },
    {
      id: "practice-4-9-multipath-auto",
      title: "Build a Full Multi-Path Auto with Pathfinding Fallback",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "autonomous path following as closed-loop control",
          "NamedCommands.registerCommand(name, command)",
          "named-command registration must happen before any path/auto is built",
          "event markers as Triggers bound to zone start/end",
          "AutoBuilder.buildAutoChooser()",
          "AutoBuilder.pathfindToPose(targetPose, constraints, goalEndVelocity)",
          "navgrid.json requirement for pathfinding",
        ],
        taughtSnippetSummaries: [
          "Wiring AutoBuilder.buildAutoChooser() to SmartDashboard as the final integration point.",
        ],
        exerciseSummary:
          "Register a named command before building any auto, chain two GUI-authored paths with " +
          "an event marker that triggers it, publish AutoBuilder.buildAutoChooser() to the dashboard, " +
          "and add a pathfindToPose command verified against a generated navgrid. Success: chooser " +
          "lists all autos, the multi-path auto runs end-to-end with no exceptions and the named " +
          "command fires at the right point, and pathfindToPose drives smoothly to the target pose " +
          "in Field2d.",
        docsLinks: [
          "https://pathplanner.dev/pplib-pathfinding.html",
          "https://pathplanner.dev/pplib-named-commands.html",
        ],
      },
    },
  ],
};

export default meta;
