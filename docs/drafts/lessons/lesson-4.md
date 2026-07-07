# Lesson 4: Autonomous Routines & Path Planning with PathPlannerLib

## Overview

This lesson turns a simulation-ready drivetrain into a robot that can drive itself. Students install
and configure PathPlannerLib on top of the IO-abstracted drivetrain subsystem built in Lesson 3,
author paths and full autonomous routines in the PathPlanner desktop GUI, wire them into robot code
via `AutoBuilder`, trigger commands mid-path with named commands and event markers, and add
on-the-fly pathfinding for situations where the robot's starting position isn't fixed. Everything is
tested and demoed in simulation, since students don't have a physical field in the classroom. The
core idea to land: **path following is closed-loop control where the setpoint comes from a
trajectory sampler instead of a human driver** — it is a direct, recognizable extension of the
PID/Motion-Magic work from Lesson 2, not a new control paradigm.

**Scaffold assumption:** students start from a provided project containing a fully IO-abstracted,
simulation-ready drivetrain subsystem — the output of Lesson 3's refactor pattern (a `DriveIO`
interface with real and sim implementations) with closed-loop velocity/position control already
wired per Lesson 2. Students do not write any new hardware-facing code in this lesson; they add
PathPlannerLib configuration and autonomous routines on top of the existing `getPose()`,
`resetPose()`, `getRobotRelativeSpeeds()`, and `driveRobotRelative()`-style methods the drivetrain
already exposes.

**Looking ahead:** the pose supplier you wire into `AutoBuilder` today (robot pose from wheel
odometry) is the exact same pose-estimation machinery Lesson 5 extends with vision-based
corrections. Everything you learn here about "the robot needs to know where it is to follow a path"
is the setup for "a camera can make that pose estimate more accurate."

Learning objectives — by the end of this session, a student can:

- Explain why path following is a closed-loop control problem and identify which part of the stack
  (trajectory sampler vs. drive controller) is responsible for tracking error.
- Author a path and a multi-path autonomous routine in the PathPlanner GUI, including rotation
  targets, constraints, and event markers.
- Configure `AutoBuilder` correctly for either a holonomic (swerve) or differential drivetrain,
  wiring it to an existing IO-abstracted drivetrain subsystem.
- Load and run a single authored path in code, and verify it tracks correctly in simulation.
- Chain multiple paths into a full auto, register named commands, and trigger them from event
  markers during path following.
- Use on-the-fly pathfinding (`AutoBuilder.pathfindToPose` / `pathfindThenFollowPath`) and explain
  when it is preferable to a pre-planned path.
- Run and debug an autonomous routine entirely in simulation, using the sim GUI's Field2d display to
  compare commanded vs. actual pose.

Prerequisites from prior lessons:

- **Lesson 1 §Command-Based Structure** — `Subsystem`, `Command`, `RobotContainer`, and binding
  commands/autonomous selection.
- **Lesson 2 §Position/Velocity Control** — PID and Motion Magic-style closed-loop control; this
  lesson reuses that intuition where the setpoint now moves continuously along a trajectory.
- **Lesson 3 §IO Abstraction Pattern** — the `DriveIO` interface and real/sim implementations that
  make the drivetrain simulation-testable; `AutoBuilder` is wired directly on top of the subsystem
  methods this pattern produces.

## Session Agenda (Timed)

Total session length: **165 minutes**.

| # | Segment | Type | Start–End | Duration |
|---|---------|------|-----------|----------|
| 4.1 | Welcome & Framing: Autonomous as Closed-Loop Control | [LECTURE] | [0:00–0:10] | 10 min |
| 4.2 | PathPlannerLib GUI Tour | [DEMO] | [0:10–0:30] | 20 min |
| 4.3 | AutoBuilder Configuration: Holonomic vs. Differential | [LECTURE] | [0:30–0:50] | 20 min |
| 4.4 | Install PathPlannerLib & Configure AutoBuilder | [HANDS-ON] | [0:50–1:15] | 25 min |
| 4.5 | Break / Checkpoint | [BREAK/CHECKPOINT] | [1:15–1:25] | 10 min |
| 4.6 | Following a Single Path | [LECTURE/DEMO] | [1:25–1:40] | 15 min |
| 4.7 | Author & Follow Your First Path in Sim | [HANDS-ON] | [1:40–2:05] | 25 min |
| 4.8 | Chaining Autos, Named Commands, Event Markers & Pathfinding | [LECTURE/DEMO] | [2:05–2:25] | 20 min |
| 4.9 | Build a Full Multi-Path Auto with Pathfinding Fallback | [HANDS-ON] | [2:25–2:45] | 20 min |

Sum: 10+20+20+25+10+15+25+20+20 = **165 minutes**.

## Segment Details

### Segment 4.1: Welcome & Framing: Autonomous as Closed-Loop Control ([LECTURE], 10 min)

- **Lecture talking points:**
  - Recap Lesson 2 (PID/Motion Magic get a mechanism to a setpoint) and Lesson 3 (the drivetrain is
    now IO-abstracted and simulation-testable). Today's payoff: combine them to make the robot drive
    itself during the 15-second autonomous period.
  - Core framing: **path following is closed-loop control where the setpoint stream comes from a
    pre-computed trajectory instead of a human joystick input.** Every 20ms, PathPlannerLib samples
    "where should the robot be right now" from the path and hands that to a controller; your
    drivetrain's existing closed-loop velocity control (Lesson 2) is what actually gets it there.
  - **Analogy:** cruise control follows a speed a human sets by turning a dial. Path following is
    cruise control where the "dial" is a pre-recorded sequence of speed/heading values — like a
    turn-by-turn GPS narrator issuing continuous instructions instead of a person.
  - **Misconception to preempt:** "PathPlannerLib drives the robot." It doesn't — it only computes a
    desired chassis speed/pose each cycle. If the underlying drivetrain's closed-loop control (from
    Lesson 2/3) is poorly tuned, path following will track badly no matter how well the path is
    authored. Debugging tracking error starts with the drivetrain, not the path.
  - Preview: the pose supplier PathPlannerLib needs (`getPose()`) comes from the same
    odometry/pose-estimator code Lesson 5 will extend with vision corrections — "knowing where you
    are" is reused across both lessons.
  - State today's learning objectives and the agenda at a glance.

### Segment 4.2: PathPlannerLib GUI Tour ([DEMO], 20 min)

- **Demo talking points/steps (mentor drives the GUI live):**
  - Introduce the PathPlanner GUI as a separate desktop application (not just a Java library) used
    to author paths/autos visually, downloaded and opened independent of VS Code.
  - Open (or create) a PathPlanner project rooted at the robot project folder — this creates a
    `deploy/pathplanner/` directory containing `settings.json`, `paths/`, and `autos/`.
  - Author one path live: double-click the field preview to drop waypoints, drag control points to
    reshape the curve, set an ideal starting/ending velocity, and (for holonomic robots) set
    rotation targets along the path.
  - Show global constraints (max velocity/acceleration/angular velocity) and constraint zones
    (region-specific speed limits, e.g. slow down near a game piece).
  - Show building an **Auto**: a sequence combining path references, wait commands, and named
    commands into one exportable routine.
  - Show the Event Markers panel: point markers vs. zoned markers (start/end position) that can
    trigger a named command during path following.
  - Briefly show the "Generate Navgrid" tool (from a field image) — needed later for pathfinding.
  - **Analogy:** waypoints and control points work like handles on a vector-drawing tool's bezier
    curve — dragging a control point reshapes the curve's direction/sharpness without moving the
    anchor point itself.
  - **Misconception to preempt:** "the GUI preview shows exactly what the robot will do." It shows
    an idealized reference trajectory. The real robot tracks it through the drive controller with
    real-world error (wheel slip, latency, mistuned gains) — always verify in sim (or on the field),
    never assume the preview is the ground truth.

### Segment 4.3: AutoBuilder Configuration: Holonomic vs. Differential ([LECTURE], 20 min)

- **Lecture talking points:**
  - `AutoBuilder` is the adapter between PathPlannerLib's generic trajectory follower and your
    specific drivetrain. It needs, at minimum: a pose supplier, a pose-reset consumer, a
    robot-relative `ChassisSpeeds` supplier, a robot-relative drive-output consumer, a path-following
    controller, a `RobotConfig`, an alliance-flip `BooleanSupplier`, and the drivetrain subsystem as
    a command requirement.
  - `RobotConfig.fromGUISettings()` loads robot mass, moment of inertia, module/track geometry, and
    max module speed — all authored in the GUI's Settings tab — so this must match what's actually
    on (or simulated for) the robot.
  - **Holonomic (swerve)** drivetrains use `PPHolonomicDriveController`, configured with separate
    translation and rotation PID constants, because a holonomic robot can control heading
    independently of translation.
  - **Differential** drivetrains use `PPLTVController` (a linear time-varying controller) instead,
    because a differential drivetrain can't strafe — heading and translation are coupled through
    wheel speeds, so the controller design is different.
  - Emphasize: the drive-output consumer **must** accept and act on robot-relative speeds, not
    field-relative. This is the single most common wiring bug.
  - This step reuses the Lesson 3 IO-abstracted subsystem's existing methods directly — no new
    hardware code is written today, only wiring.
  - **Analogy:** `AutoBuilder` is like a universal adapter plug. One side (the trajectory-following
    "socket") is always the same; the other side has different plug shapes for holonomic vs.
    differential robots. `RobotConfig` is the label on the adapter describing your robot's physical
    specs so the socket knows how hard it can push.
  - **Misconception to preempt #1:** "I need to write my own PID loop for path following."
    `PPHolonomicDriveController`/`PPLTVController` already *are* that loop — you only supply raw
    state and consume the commanded output through your existing Lesson 2 closed-loop control.
  - **Misconception to preempt #2:** forgetting the alliance-flip supplier. Paths are always
    authored on a blue-alliance origin; without wiring alliance flipping, autos run mirrored/on the
    wrong side of the field when the robot is set to the red alliance.

### Segment 4.4: Install PathPlannerLib & Configure AutoBuilder ([HANDS-ON], 25 min)

- **Starter scaffold:** the provided Lesson 3 output project — an IO-abstracted, simulation-ready
  drivetrain subsystem (`DriveIO` + real/sim implementations) with closed-loop velocity/position
  control already wired, exposing pose/speeds accessor methods.
- **Task:**
  1. Install the PathPlannerLib vendor library via VS Code's WPILib "Manage Vendor Libraries" →
     "Install new libraries (online)" using the current vendordep JSON URL.
  2. Open the PathPlanner GUI, create a project rooted at the robot project folder.
  3. In the GUI Settings tab, fill in robot mass, MOI, bumper size, and module locations (swerve) or
     track width (differential) to match the scaffold's simulated drivetrain.
  4. In the drivetrain subsystem's constructor, call `AutoBuilder.configure(...)` with the
     controller matching the scaffold's drivetrain type (holonomic or differential), wiring the
     existing `getPose`/`resetPose`/`getRobotRelativeSpeeds`/`driveRobotRelative`-style methods.
  5. Build the project.
- **Success criteria:** the project compiles with no errors; `AutoBuilder.configure()` is present
  and uses the controller type matching the scaffold's drivetrain; running the robot code in
  simulation starts up without an exception from `RobotConfig` loading (a mismatched or missing
  GUI settings file throws at startup — this is a fast way to confirm configuration is wired
  correctly even before any path exists).

### Segment 4.5: Break / Checkpoint ([BREAK/CHECKPOINT], 10 min)

- Mentor circulates and confirms each student's `AutoBuilder.configure()` call compiles and the
  robot code boots in simulation without a `RobotConfig`-related exception before moving on.

### Segment 4.6: Following a Single Path ([LECTURE/DEMO], 15 min)

- **Lecture/demo talking points:**
  - `PathPlannerPath.fromPathFile("Path Name")` loads a path JSON authored in the GUI (deployed
    under `deploy/pathplanner/paths/`) by name.
  - `AutoBuilder.followPath(path)` returns a `Command` that samples the path each cycle and drives
    the robot along it, firing any event markers on the way. Wrap path loading in a try/catch, since
    a missing/misnamed file throws.
  - Live demo: author a short straight/curved test path in the GUI, deploy, bind
    `AutoBuilder.followPath(...)` to a button or the autonomous chooser, run in simulation, and
    watch the sim GUI's Field2d widget show the robot tracking the path.
  - If tracking error is large, the fix is usually tuning the translation/rotation PID constants
    passed into `PPHolonomicDriveController`/`PPLTVController` — the same PID intuition from
    Lesson 2, just now chasing a moving setpoint instead of a fixed one.
  - **Analogy:** following a path is like following a dance instructor's video played back in real
    time — you (the drivetrain) chase a continuously moving target, and how tightly you keep up
    depends on your own trained reflexes (the quality of your Lesson 2 closed-loop tuning), not on
    how good the instructor's choreography (the path) is.
  - **Misconception to preempt:** "if my robot doesn't follow the path correctly in sim, my path
    must be wrong." Usually the cause is drivetrain tuning or an `AutoBuilder` wiring bug
    (robot-relative vs. field-relative speeds is the most common), not the authored path itself.
    Check the simple things first before re-authoring the path.

### Segment 4.7: Author & Follow Your First Path in Sim ([HANDS-ON], 25 min)

- **Starter scaffold:** the project from Segment 4.4, with `AutoBuilder` already configured.
- **Task:**
  1. In the PathPlanner GUI, author a new path ("Test Path") with 2–3 waypoints across the
     simulated field.
  2. Build/deploy so the path JSON is available to the simulated robot code.
  3. In `RobotContainer` (or an autonomous command factory), create a command:
     `AutoBuilder.followPath(PathPlannerPath.fromPathFile("Test Path"))`, and set it as (or add it
     to) the autonomous chooser.
  4. Launch robot simulation with the sim GUI open, enable autonomous mode, and watch the Field2d
     widget display the robot's pose tracking the path shape.
  5. If drift/tracking error looks excessive, adjust the translation/rotation PID constants passed
     into the path-following controller and re-run.
- **Success criteria:** in simulation, the robot's Field2d icon visibly follows the authored path's
  shape with reasonable tracking error, and the auto command finishes (ends) cleanly with no
  exceptions printed to the console.

### Segment 4.8: Chaining Autos, Named Commands, Event Markers & Pathfinding ([LECTURE/DEMO], 20 min)

- **Lecture/demo talking points:**
  - `NamedCommands.registerCommand("name", command)` registers a command under a string key.
    **Named commands must be registered before any PathPlanner paths or autos are constructed** —
    put registration early in `RobotContainer`, right after subsystem construction and before
    building the auto chooser.
  - Event markers in the GUI come in two flavors: point markers (fire once at a location) and zoned
    markers (bound to a start/end position along the path, which can also be used as `Trigger`s to
    bind commands to the zone's rising/falling edge).
  - Building a full **Auto** in the GUI means chaining multiple path references, wait commands, and
    named-command triggers into one sequence, exported as a single JSON under
    `deploy/pathplanner/autos/`. `AutoBuilder.buildAutoChooser()` auto-populates a
    `SendableChooser` from every auto found there.
  - On-the-fly pathfinding: `AutoBuilder.pathfindToPose(targetPose, constraints, goalEndVelocity)`
    computes a path live, at runtime, from the robot's current pose to any target pose. It requires
    a `navgrid.json` (generated in the GUI from a field image, marking obstacles) so the pathfinder
    can route around field structures.
  - `AutoBuilder.pathfindThenFollowPath(path, constraints)` combines both: pathfind live to the
    start of a pre-planned path, then hand off to that path's precise, optimized following — useful
    when the robot's starting position varies but the rest of the route is fixed.
  - **Analogy:** named commands are subroutines your path can "call" mid-flight (e.g., "run intake"
    as the robot crosses a game piece); pathfinding is live GPS rerouting, while a pre-planned path
    is a memorized route — competitive autos typically mix both, using pre-planned paths for
    precision and pathfinding for flexibility.
  - **Misconception to preempt #1:** "named commands are looked up over the network at runtime by
    the GUI." No — they are a plain Java `String → Command` map registered at startup. The GUI only
    stores the string name, so a typo in the GUI's event marker name silently does nothing (no
    compile error, no runtime exception) — always double-check spelling matches exactly.
  - **Misconception to preempt #2:** "pathfinding replaces pre-planned paths." It doesn't — pathfinding
    is best for reactive, variable-start moves; pre-planned, optimized paths are faster and more
    precise for repeatable, scripted parts of an auto.

### Segment 4.9: Build a Full Multi-Path Auto with Pathfinding Fallback ([HANDS-ON], 20 min)

- **Starter scaffold:** the project from Segment 4.7, with a working single-path follow command.
- **Task:**
  1. In `RobotContainer`, register at least one named command (e.g., a placeholder print/telemetry
     command, or a real intake/mechanism command if the scaffold provides one) **before** any
     path/auto is constructed.
  2. In the PathPlanner GUI, build a two-path Auto that chains "Test Path" into a second path, with
     an event marker partway through that triggers the registered named command.
  3. Call `AutoBuilder.buildAutoChooser()` in `RobotContainer` and publish it to
     SmartDashboard/Shuffleboard.
  4. Generate a navgrid in the GUI, then add a separate command using
     `AutoBuilder.pathfindToPose(...)` to drive from the robot's current simulated pose to a fixed
     target pose (e.g., a scoring location).
  5. Run the selected multi-path auto in simulation end-to-end, then separately trigger the
     pathfinding command and observe it in the Field2d widget.
- **Success criteria:** the auto chooser lists all authored autos; the selected multi-path auto runs
  start to finish in simulation with no exceptions, and the named command's effect is observable
  (console log or simulated mechanism state change) at the correct point in the sequence; the
  `pathfindToPose` command drives the simulated robot smoothly to the target pose, visible in
  Field2d.

## Reference Links

- [PathPlannerLib Getting Started](https://pathplanner.dev/pplib-getting-started.html) — vendor
  library install (vendordep JSON URL), and first `AutoBuilder.configure()` code for both holonomic
  and differential drivetrains.
- [Build an Auto](https://pathplanner.dev/pplib-build-an-auto.html) — full worked example of
  `AutoBuilder.configure()` wiring, `RobotConfig.fromGUISettings()`, and building the autonomous
  chooser; use this as the canonical code reference for Segments 4.3–4.4.
- [Follow a Single Path](https://pathplanner.dev/pplib-follow-a-single-path.html) —
  `PathPlannerPath.fromPathFile` + `AutoBuilder.followPath` example for Segment 4.6/4.7.
- [Named Commands](https://pathplanner.dev/pplib-named-commands.html) — `NamedCommands.registerCommand`
  usage and the "register before building autos" timing requirement, for Segment 4.8.
- [Triggers](https://pathplanner.dev/pplib-triggers.html) — using event markers as `Trigger`s bound
  to a path's start/end zones, for Segment 4.8.
- [Pathfinding](https://pathplanner.dev/pplib-pathfinding.html) — `pathfindToPose` /
  `pathfindThenFollowPath` signatures and the `navgrid.json` requirement, for Segment 4.8/4.9.
- [PathPlanner GUI](https://pathplanner.dev/pathplanner-gui.html) — overview/download of the
  desktop GUI application used throughout the lesson.
- [Editing Paths and Autos](https://pathplanner.dev/gui-editing-paths-and-autos.html) — reference
  for waypoints, rotation targets, constraint zones, event markers, and building Autos in the GUI,
  for Segment 4.2.
- [GUI Settings](https://pathplanner.dev/gui-settings.html) — the Settings tab fields (mass, MOI,
  module geometry) that back `RobotConfig.fromGUISettings()`, for Segment 4.4.
- [PathPlannerLib (landing page)](https://pathplanner.dev/pathplannerlib.html) — top-level index
  into the library's Java/C++/Python API docs, useful for looking up any class mentioned above.
- [Swerve Drive Odometry — WPILib Docs](https://docs.wpilib.org/en/stable/docs/software/kinematics-and-odometry/swerve-drive-odometry.html) —
  background on the pose/odometry supplier `AutoBuilder` needs; bridges into Lesson 5.
- [Pose Estimators — WPILib Docs](https://docs.wpilib.org/en/stable/docs/software/advanced-controls/state-space/state-space-pose-estimators.html) —
  the pose-estimator machinery that Lesson 5 extends with vision measurements; cite when framing
  the pose supplier in Segment 4.1/4.3.
- [The Field2d Widget — WPILib Docs](https://docs.wpilib.org/en/stable/docs/software/dashboards/glass/field2d-widget.html) —
  how to visualize commanded vs. actual pose in the simulator GUI, used throughout the hands-on
  segments to verify path tracking.

## Content Data Needed From Web Team

- **Segment 4.1:**
  - Diagram: "Control loop comparison" — two side-by-side block diagrams. Left: teleop control loop
    (joystick input → drive controller → motors → encoders/gyro feedback). Right: autonomous control
    loop (trajectory sampler output at time *t* → drive controller → motors → encoders/gyro feedback
    → pose estimator feeds back into trajectory sampler's error term). Caption emphasizing the drive
    controller box is identical in both diagrams.
  - Callout (tip): "Path following quality is bounded by your Lesson 2 closed-loop tuning — bad PID
    gains will show up as tracking error no matter how good the path is."
- **Segment 4.2:**
  - Code/config snippet, `deploy/pathplanner/settings.json` (descriptive only, not hand-authored):
    a short illustrative excerpt showing the shape of a GUI-exported settings file (robot
    dimensions, module config) so students recognize what the GUI writes to disk.
  - Diagram: annotated screenshot-style mockup of the PathPlanner GUI path editor, labeling:
    waypoint (anchor point), control point (handle), rotation target marker, constraint zone
    overlay, and the Autos panel listing chained paths + named commands.
  - Interactive widget idea: an embedded before/after slider showing a path's shape changing as a
    control point is dragged (illustrates anchor vs. control point relationship from the analogy).
- **Segment 4.3:**
  - Code snippet, Java, `Drivetrain.java` (constructor) — full `AutoBuilder.configure(...)` call for
    a **holonomic** drivetrain: pose supplier, reset consumer, robot-relative speeds supplier,
    robot-relative drive consumer, `new PPHolonomicDriveController(translationPID, rotationPID)`,
    `RobotConfig.fromGUISettings()`, alliance-flip `BooleanSupplier` from `DriverStation.getAlliance()`,
    and `this` as the subsystem requirement.
  - Code snippet, Java, `Drivetrain.java` (constructor) — the same call for a **differential**
    drivetrain, substituting `new PPLTVController(dt)` for the controller argument, so students can
    diff the two side by side.
  - Callout (warning): "The drive-output consumer must accept robot-relative `ChassisSpeeds`, not
    field-relative — this is the #1 AutoBuilder wiring bug."
  - Callout (misconception): "AutoBuilder's controller already is your path-following PID loop —
    don't write a second one."
- **Segment 4.4:**
  - Code snippet, JSON/text — the current PathPlannerLib vendordep install URL, formatted as a
    copy-paste block for the WPILib "Install new libraries (online)" dialog.
  - Diagram: flow of files — GUI Settings tab → `settings.json` → `RobotConfig.fromGUISettings()` in
    robot code, showing which physical values map to which GUI fields.
- **Segment 4.6/4.7:**
  - Code snippet, Java, `RobotContainer.java` — `PathPlannerPath.fromPathFile("Test Path")` wrapped
    in try/catch, and `AutoBuilder.followPath(path)` bound to the autonomous command.
  - Screenshot/diagram: sim GUI Field2d widget showing two overlaid traces — the commanded/reference
    path (dashed) and the actual simulated robot pose (solid), to teach students what "good
    tracking" vs. "drifting" looks like visually.
  - Callout (tip): "If tracking is bad in sim, check AutoBuilder wiring and PID gains before
    re-authoring the path."
- **Segment 4.8:**
  - Code snippet, Java, `RobotContainer.java` — `NamedCommands.registerCommand("PrintIntake", ...)`
    placed before subsystem/auto-chooser construction, with an inline comment marking the required
    ordering.
  - Diagram: an Auto sequence timeline — Path A → event marker (named command triggers) → Path B →
    wait command → end, mirroring the GUI's Auto editor layout.
  - Code snippet, Java, `RobotContainer.java` — `AutoBuilder.pathfindToPose(targetPose, constraints,
    goalEndVelocity)` and, separately, `AutoBuilder.pathfindThenFollowPath(path, constraints)`, with
    a one-line comment on when to use each.
  - Callout (warning): "Named command strings are matched by exact text with no compile-time check —
    a typo in the GUI silently does nothing."
  - Callout (misconception): "Pathfinding doesn't replace pre-planned paths — use pre-planned for
    precision, pathfinding for variable starting positions."
- **Segment 4.9:**
  - Code snippet, Java, `RobotContainer.java` — `AutoBuilder.buildAutoChooser()` wired to
    SmartDashboard, as the final integration point students should have working by end of session.
  - Interactive/verification checklist widget: a checkbox list mirroring the segment's success
    criteria (chooser populated / auto runs end-to-end / named command fires / pathfindToPose
    reaches target) for students to self-check before the session ends.

## Common Pitfalls / FAQ

- **Named command never fires, no error at all.** The string passed to a GUI event marker doesn't
  exactly match the string used in `NamedCommands.registerCommand(...)` — there's no compile-time or
  runtime check, so typos fail silently. Double-check spelling and registration order (must be
  before any auto/path is built).
- **Auto runs mirrored or drives off the wrong side of the field.** The alliance-flip
  `BooleanSupplier` was omitted or hardcoded in `AutoBuilder.configure()`. Paths are always authored
  on a blue-alliance origin; wire it to `DriverStation.getAlliance()`.
- **Robot spins out or drives in the wrong direction entirely.** The drive-output consumer passed to
  `AutoBuilder.configure()` is treating the incoming `ChassisSpeeds` as field-relative when it must
  be robot-relative (or vice versa in the speeds supplier). This is the most common configuration
  bug — check both directions of the wiring.
- **`RobotConfig.fromGUISettings()` throws at startup.** The GUI project's `settings.json` doesn't
  exist yet, or wasn't deployed/synced with the robot code — create/save the GUI project inside the
  robot project root and confirm `deploy/pathplanner/settings.json` exists before running.
- **Robot follows the path in the wrong shape or a stale version of it.** The path was edited in the
  GUI but the project wasn't rebuilt/redeployed, so simulation is still running an old copy — always
  rebuild after any GUI edit.
- **Holonomic robot never rotates during a path even though rotation targets are set.** The rotation
  PID constants passed to `PPHolonomicDriveController` are zero or missing — heading control is a
  separate PID loop from translation and must be explicitly configured.
- **`pathfindToPose` throws or ignores field obstacles.** No `navgrid.json` exists in
  `deploy/pathplanner/`. Generate one from the GUI's field image tool before using any pathfinding
  command.
- **Differential-drive project won't compile after following a swerve tutorial verbatim.** Swerve
  examples pass module locations into `RobotConfig`/kinematics that don't apply to a differential
  robot — use the differential-specific `RobotConfig` overload and `PPLTVController`, not
  `PPHolonomicDriveController`.
- **Build fails after installing PathPlannerLib with confusing dependency errors.** The PathPlanner
  GUI app version and the installed vendordep library version are from different major releases —
  keep both on the same major version, and remove any stale/duplicate vendordep JSON if the library
  was previously installed a different way.
