# Lesson 1: General Structure of WPILib Code

## Overview

This lesson is students' first hands-on contact with real FRC robot code. Rather than starting
from a pre-built scaffold, students create a brand-new WPILib command-based project themselves,
live, using the WPILib VS Code extension — so they see exactly what "an FRC robot project" is made
of before they start editing one. The lesson builds a mental model of the command-based framework
(the declarative pattern almost all modern FRC teams use), tours the anatomy of a generated
project (`Main`, `Robot`, `RobotContainer`, `Constants`), and has students write their first
`Subsystem` and `Command` — a simple drivetrain — then wire it to an Xbox controller and drive it
in the simulator. Getting this mental model right matters because every later lesson (closed-loop
control, multi-subsystem architecture, autonomous routines, vision) is written as more subsystems
and commands layered on exactly this skeleton. **Scaffold assumption: NONE.** There is no starter
repo for this lesson — students create the project from scratch via the VS Code extension's "New
Project" wizard, live, during the DEMO/HANDS-ON segments.

**Learning objectives** — by the end of this session, a student can:
- Create a new WPILib command-based Java project from scratch using the WPILib VS Code extension.
- Identify and explain the role of each generated file/class: `Main`, `Robot`, `RobotContainer`,
  `Constants`, and `build.gradle`.
- Explain, in their own words, the difference between the raw `TimedRobot` iterative model and the
  command-based framework built on top of it (what problem command-based solves).
- Explain what a `Subsystem` is (hardware ownership + resource locking) and what a `Command` is
  (a start/execute/end/isFinished-scoped action), and how the `CommandScheduler` connects them.
- Write a simple subsystem class (e.g., a two-motor drivetrain) and a command that uses it,
  including a **default command**.
- Instantiate a controller (`CommandXboxController`), read joystick axes, and bind a button to a
  command (`Trigger`/`onTrue`/`whileTrue`).
- Deploy/run the code in the WPILib simulator (not real hardware) and verify the robot subsystem
  responds to simulated joystick input.

**Prerequisites from prior lessons:** None — this is Lesson 1 of 5. This lesson assumes solid
general Java/OOP fundamentals only (classes, constructors, interfaces, methods, basic generics) —
no prior WPILib or FRC-specific knowledge is assumed. Lesson 2 (closed-loop control) will directly
extend the drivetrain subsystem built in this lesson, so keep that in mind when teaching it: don't
present it as a one-off toy.

## Session Agenda (Timed)

Total session length: **165 minutes** (2 hours 45 minutes).

| # | Segment | Type | Start–End | Duration |
|---|---------|------|-----------|----------|
| 1.1 | Welcome & the big picture: what is "robot code"? | [LECTURE] | 0:00–0:15 | 15 min |
| 1.2 | Command-based architecture: TimedRobot vs. command-based | [LECTURE] | 0:15–0:35 | 20 min |
| 1.3 | Creating a new project live via the WPILib VS Code extension | [DEMO] | 0:35–0:50 | 15 min |
| 1.4 | Students create their own project & tour the anatomy | [HANDS-ON] | 0:50–1:10 | 20 min |
| 1.5 | Break | [BREAK/CHECKPOINT] | 1:10–1:20 | 10 min |
| 1.6 | Building a Subsystem + Command together (drivetrain) | [DEMO] | 1:20–1:40 | 20 min |
| 1.7 | Students write their own subsystem + command | [HANDS-ON] | 1:40–2:05 | 25 min |
| 1.8 | Controller input & binding commands to triggers | [DEMO] | 2:05–2:20 | 15 min |
| 1.9 | Wire the controller, deploy to simulator, verify | [HANDS-ON] | 2:20–2:40 | 20 min |
| 1.10 | Wrap-up, Q&A, preview of Lesson 2 | [LECTURE] | 2:40–2:45 | 5 min |

Sum check: 15+20+15+20+10+20+25+15+20+5 = **165 minutes.**

## Segment Details

### Segment 1.1: Welcome & the big picture: what is "robot code"? ([LECTURE], 15 min)

- **Talking points:**
  - Frame the whole course up front: 5 lessons, this one is the "skeleton" lesson — everything
    else (closed-loop control, multi-subsystem architecture, autonomous, vision) is written
    *inside* the structure we build today. Nothing here is thrown away later.
  - A robot program is just a normal Java program with one twist: it runs inside a loop imposed by
    the FRC Driver Station / roboRIO, and it has to react to two outside worlds — human input
    (joysticks) and physical hardware (motors, sensors) — in real time, safely.
  - Every FRC robot program, no matter how it's organized internally, is ultimately a subclass of
    `TimedRobot` that gets periodic callbacks (`robotInit`, `robotPeriodic`, `teleopPeriodic`,
    `autonomousPeriodic`, etc.) roughly 50 times per second (every 20 ms).
  - **Analogy:** Think of `TimedRobot` like a game engine's main loop — it doesn't know or care
    what your game (robot) *does*; it just guarantees "your code gets a turn every 20 ms." What you
    put in that turn is up to you — and that's exactly the problem command-based programming
    solves: writing that "what to do this turn" logic by hand for a whole robot gets messy fast.
  - **Common misconception to preempt:** Students may think "robot code" must be radically
    different from anything they've written (embedded/real-time voodoo). Reassure them: it's
    ordinary Java, running on a normal JVM (the roboRIO runs a Linux JVM), with ordinary OOP. The
    only new things are (a) the periodic-callback lifecycle and (b) two new library-provided
    abstractions (Subsystem, Command) for organizing that lifecycle cleanly.
  - Preview what students will have working by the end of today: a simulated two-motor drivetrain
    they can drive around with an Xbox controller, entirely in software (no hardware required).

### Segment 1.2: Command-based architecture: TimedRobot vs. command-based ([LECTURE], 20 min)

- **Talking points:**
  - Show (on slide/whiteboard, not yet in code) what "raw" `TimedRobot` code looks like if you
    just write robot logic directly in `teleopPeriodic()`: motor.set(joystick.getY()),
    if(button) { intake.set(1) } else { intake.set(0) }, all piling up in one giant method. This is
    the "before" picture.
  - Explain the pain this causes at scale: as robots grow to 5-10 subsystems (drive, intake,
    shooter, climber, ...), one giant periodic method becomes unreadable and bug-prone — especially
    around "what happens if two things want the same motor at once" and "how do I sequence actions
    over multiple periodic calls" (e.g., "extend arm, THEN close claw, THEN retract").
  - Introduce command-based as the WPILib-provided answer: a **declarative** framework where you
    describe *what* should happen ("this command runs when this button is held, and it needs the
    drivetrain") and a `CommandScheduler` handles *when* to actually call your code each loop
    iteration. Cite that WPILib explicitly recommends command-based for new teams.
  - Two core abstractions, at a glance (deep dive comes in Segment 1.6):
    - **Subsystem** — represents a piece of hardware (or a logical grouping of hardware) that the
      scheduler treats as an exclusively-lockable resource — only one command can control a given
      subsystem at a time.
    - **Command** — represents an action with a defined lifecycle: `initialize()` (once, on start),
      `execute()` (every loop tick while running), `end()` (once, on finish/interrupt), and
      `isFinished()` (tells the scheduler when it's done).
  - **Analogy:** A Subsystem is like a shared resource/lock in concurrent programming (e.g., a
    `Mutex` around a piece of hardware) — only one "thread of control" (Command) may hold it at a
    time, so two commands can never fight over the same motor. A Command is like a state machine
    with exactly four states: not started → running → ended, expressed as four overridable methods.
  - **Common misconception to preempt:** "Command-based" is not a totally separate runtime from
    `TimedRobot` — it's a layer built *on top of* `TimedRobot`. The command-based template's
    `Robot.java` is still a `TimedRobot` subclass; it just delegates essentially everything to a
    `CommandScheduler.getInstance().run()` call in `robotPeriodic()`. Students should not think of
    these as two competing frameworks to choose between at random — command-based is TimedRobot,
    with conventions layered on.
  - Briefly name-drop the four generated classes they're about to see: `Main` (JVM entry point,
    essentially never edited), `Robot` (thin TimedRobot subclass, mostly just calls the scheduler),
    `RobotContainer` (where subsystems are instantiated, controllers wired, and button bindings
    declared), `Constants` (static final constants shared across the project).

### Segment 1.3: Creating a new project live via the WPILib VS Code extension ([DEMO], 15 min)

- **Talking points / demo script:**
  - Confirm everyone has the WPILib VS Code installation already done (this should be pre-work
    before session 1 — flag to mentor: verify in advance, this demo assumes it's already installed).
  - Open VS Code (the WPILib-flavored install, not a generic VS Code), open the command palette
    (`Ctrl+Shift+P`), type "WPILib", and select **Create a new project**.
  - Walk through the New Project Creator wizard on-screen: project type = "Template", language =
    Java, template = "Command Robot" (skeleton/command-based), then set Project Name, Team Number,
    and base folder. Explicitly call out: **do not create the project inside a OneDrive-synced
    folder** — OneDrive's file locking breaks the Gradle build.
  - Click "Generate Project", open it when prompted, and give the Gradle sync a moment (mention:
    first sync downloads dependencies and can take a couple of minutes — good moment for a "while
    that installs" aside about what Gradle is doing, at a very high level: fetching WPILib/vendor
    libraries and setting up the build).
  - Open the Explorer sidebar and show the generated tree: `src/main/java/frc/robot/` containing
    `Main.java`, `Robot.java`, `RobotContainer.java`, `Constants.java`, and a `subsystems/` and
    `commands/` package (may be empty or contain an example). Also point out `build.gradle`,
    `.wpilib/wpilib_preferences.json`, and `vendordeps/`.
  - **Analogy:** Creating a project this way is like `npx create-react-app` or `dotnet new` —
    a scaffolding tool that saves you from hand-writing boilerplate that would otherwise be
    identical across every FRC team's first commit.
  - **Common misconception to preempt:** Students may expect to see one big `Main` method like a
    typical intro-CS assignment. Emphasize `Main.java` is intentionally nearly empty (it just boots
    `Robot`) and that's normal — the interesting code lives in `Robot`/`RobotContainer` and the
    subsystem/command classes they'll write themselves.

### Segment 1.4: Students create their own project & tour the anatomy ([HANDS-ON], 20 min)

- **Starter scaffold assumed:** None — students start from nothing, same as the mentor demo.
- **Task:**
  1. Each student creates their own new Command Robot template project via the WPILib extension
     (own team number/project name), following the exact steps just demoed.
  2. Once Gradle sync finishes, open `Robot.java` and find the `CommandScheduler.getInstance().run()`
     call inside `robotPeriodic()`. Add a comment above it explaining, in their own words, why this
     line is essential.
  3. Open `RobotContainer.java` and locate the constructor and the (likely empty or stubbed)
     `configureBindings()` method.
  4. Open `Constants.java` and add one new `public static final` constant (e.g., a controller USB
     port number, `OperatorConstants.kDriverControllerPort = 0`) — get comfortable editing the file
     before it matters functionally.
  5. Run a build via the WPILib extension (`Ctrl+Shift+P` → "WPILib: Build Robot Code") and confirm
     it succeeds with no errors.
- **Success criteria:** Project builds successfully from the command palette with a "Build
  successful" notification; student can point to and describe, out loud to a neighbor or mentor,
  what `Main`, `Robot`, `RobotContainer`, and `Constants` are each responsible for; the added
  constant compiles.

### Segment 1.5: Break ([BREAK/CHECKPOINT], 10 min)

- Checkpoint for the mentor: by this point every student should have a building, empty command-based
  project open. Use the break to spot-check laptops and fix any Gradle sync/JDK issues one-on-one
  before moving on — Segment 1.6 assumes everyone's project builds.

### Segment 1.6: Building a Subsystem + Command together (drivetrain) ([DEMO], 20 min)

- **Talking points / live-coding script:**
  - State the concrete goal for the rest of the session: a `DriveSubsystem` wrapping two motors
    (left/right side of a simple differential drive), driven by an arcade-drive command bound to
    an Xbox controller, running in simulation. Explicitly tell students: **this exact subsystem is
    what Lesson 2 (closed-loop control) will extend** — so we're deliberately keeping it simple and
    generic now, not painting ourselves into a corner with a mechanism-specific shape.
  - Live-code `DriveSubsystem extends SubsystemBase` in `subsystems/DriveSubsystem.java`:
    - Two motor controller fields (use `PWMSparkMax` for simulation-friendliness — no CAN bus/vendor
      config needed to get something moving in sim today).
    - A public method `arcadeDrive(double forwardSpeed, double rotationSpeed)` that computes
      left/right motor outputs (mention `DifferentialDrive` from WPILib as the "don't reinvent this
      math" helper, but show the plain arithmetic first so students understand what it's doing
      underneath).
    - No constructor logic beyond wiring up the motors — emphasize subsystems should mostly just
      *expose behavior*, not contain decision logic.
  - Live-code `commands/ArcadeDriveCommand.java` extending `Command`: constructor takes the
    `DriveSubsystem` and two `DoubleSupplier`s (forward/rotation), `addRequirements(driveSubsystem)`
    in the constructor, `execute()` calls `driveSubsystem.arcadeDrive(...)`, and `isFinished()`
    returns `false` (it runs until interrupted — a drive command has no natural "done" state).
  - Explain `addRequirements()` explicitly: this is the line that tells the scheduler "this command
    needs exclusive use of this subsystem" — without it, two commands could both try to drive the
    motors in the same tick.
  - Introduce the **default command** concept: `driveSubsystem.setDefaultCommand(new
    ArcadeDriveCommand(...))` in `RobotContainer` — the command that runs automatically whenever no
    other command needs the subsystem. This is how teleop driving "just happens" without a button.
  - **Analogy:** A default command is like a screensaver — it's what runs when nothing more urgent
    (a button-triggered command) has claimed the resource.
  - **Common misconception to preempt:** Students often want to put the joystick-reading logic
    inside the *subsystem*. Push back on this explicitly: subsystems should stay "dumb" (own
    hardware, expose methods); reading input and deciding *when* to call those methods belongs in
    commands/`RobotContainer`. This separation is exactly what makes the same `DriveSubsystem`
    reusable in teleop, autonomous, and (later lessons) PathPlanner-driven trajectories without
    modification.

### Segment 1.7: Students write their own subsystem + command ([HANDS-ON], 25 min)

- **Starter scaffold assumed:** The empty Command Robot template project from Segment 1.4 (no
  subsystem/command files yet — students create these from scratch, mirroring the demo).
- **Task:**
  1. Create `subsystems/DriveSubsystem.java` per the live-coded pattern: two `PWMSparkMax` motors
     (pick any unused PWM ports, e.g. 0 and 1), an `arcadeDrive(double, double)` method.
  2. Create `commands/ArcadeDriveCommand.java`: constructor accepting the subsystem and two
     `DoubleSupplier`s, `addRequirements(...)`, `execute()`, `isFinished()` returning `false`.
  3. In `RobotContainer`, instantiate the `DriveSubsystem` as a field and call
     `driveSubsystem.setDefaultCommand(...)` passing suppliers that (for now) can be hardcoded
     lambdas returning `0.0` — controller wiring comes in Segment 1.9.
  4. Build the project and fix any compile errors.
- **Success criteria:** Project builds with the new `DriveSubsystem` and `ArcadeDriveCommand`
  classes present; student can explain, pointing at their own code, which line registers the
  requirement on the subsystem and which line sets the default command; mentor spot-checks that
  `isFinished()` correctly returns `false` (a common bug is returning `true`, which causes the
  command to immediately end every tick).

### Segment 1.8: Controller input & binding commands to triggers ([DEMO], 15 min)

- **Talking points / demo script:**
  - Introduce `CommandXboxController` (constructed with a USB port number matching the Driver
    Station's assigned controller slot) as the recommended input class for command-based projects
    — it exposes both raw axis getters (`getLeftY()`, `getRightX()`) and `Trigger`-returning button
    methods (`.a()`, `.b()`, `.rightBumper()`, etc.).
  - Wire the default command's suppliers to real controller axes:
    `() -> -controller.getLeftY()` for forward (note the sign flip — Y axes on most game
    controllers report "up" as negative, which surprises everyone the first time).
  - Demonstrate binding a button to a command using a `Trigger`, e.g.
    `controller.a().onTrue(new InstantCommand(...))` or `.whileTrue(...)`, and explain the
    difference: `onTrue` fires once when the button is pressed; `whileTrue` runs the command for as
    long as the button is held and cancels it on release.
  - **Analogy:** A `Trigger` is like a DOM event listener — you're declaring "when this condition
    becomes true, do this" rather than polling `if (button.getAsBoolean())` yourself every loop
    (though that raw polling is exactly what a `Trigger` does internally, once per scheduler run).
  - **Common misconception to preempt:** Binding code (`configureBindings()`) *declares* bindings
    once, at startup — it does not re-run every loop. Students sometimes expect to see the
    `onTrue`/`whileTrue` lines "execute" repeatedly and get confused when a print statement placed
    there only fires once. Clarify: the binding call runs once; the *scheduler* checks the
    `Trigger`'s condition every loop and fires the command according to that check.
  - Also demonstrate deploying/running in simulation here as a live preview (full hands-on repeat
    comes next): `Ctrl+Shift+P` → "WPILib: Simulate Robot Code", choosing the Sim GUI, and enabling
    teleop mode from the simulator's Driver Station-like panel.

### Segment 1.9: Wire the controller, deploy to simulator, verify ([HANDS-ON], 20 min)

- **Starter scaffold assumed:** Each student's own `DriveSubsystem` + `ArcadeDriveCommand` +
  `RobotContainer` from Segment 1.7.
- **Task:**
  1. In `RobotContainer`, instantiate a `CommandXboxController` on port 0 and replace the hardcoded
     `0.0` suppliers in the default command with real axis reads (left stick Y for forward, right
     stick X for rotation), remembering the sign flip on the Y axis.
  2. Add one button binding: right bumper `.whileTrue(...)` running a simple `InstantCommand` (or a
     one-off command) that, for now, just prints a message to the console — establishing the
     mechanical pattern of "button → Trigger → command" that later lessons will reuse for real
     mechanisms.
  3. Launch "WPILib: Simulate Robot Code", choose the Sim GUI, and use the "Joysticks" tab (or a
     connected physical controller/keyboard mapped as a joystick) to enable Teleoperated mode and
     move the sticks.
  4. Observe motor output values changing in the Sim GUI's PWM outputs panel in response to stick
     movement, and confirm the console print appears when the bound button is pressed.
- **Success criteria:** Simulator launches without exceptions; moving the left stick changes both
  PWM output values in the Sim GUI in the expected direction; moving the right stick changes them
  in a differential (turning) pattern; pressing the bound button produces the console message while
  held.

### Segment 1.10: Wrap-up, Q&A, preview of Lesson 2 ([LECTURE], 5 min)

- **Talking points:**
  - Recap the mental model in one breath: `TimedRobot` gives you a periodic loop; command-based
    gives you `Subsystem` (owns hardware, exposes behavior) and `Command` (an action with a
    lifecycle) so you never hand-write the "what runs when" logic yourself; `RobotContainer` is
    where it's all wired together.
  - Reiterate: the `DriveSubsystem` built today is not a throwaway example — Lesson 2 opens by
    extending it with closed-loop (PID/feedback) control, so keep today's project.
  - Take questions; explicitly ask if anyone's simulator didn't show motor output moving, and note
    that down for a mentor follow-up before Lesson 2.

## Reference Links

- [What Is "Command-Based" Programming?](https://docs.wpilib.org/en/stable/docs/software/commandbased/what-is-command-based.html) — the conceptual framing for Segment 1.2; explains the declarative model and why WPILib recommends it.
- [Command-Based Programming (index)](https://docs.wpilib.org/en/stable/docs/software/commandbased/index.html) — landing page/table of contents for the whole command-based docs section; good "further reading" pointer for students.
- [Structuring a Command-Based Robot Project](https://docs.wpilib.org/en/stable/docs/software/commandbased/structuring-command-based-project.html) — authoritative description of `Main`/`Robot`/`RobotContainer`/`Constants`, used for Segment 1.3–1.4's project tour.
- [Subsystems](https://docs.wpilib.org/en/stable/docs/software/commandbased/subsystems.html) — reference for writing `DriveSubsystem` correctly, including `periodic()` and default commands, for Segment 1.6.
- [Commands](https://docs.wpilib.org/en/stable/docs/software/commandbased/commands.html) — reference for the `initialize`/`execute`/`end`/`isFinished` lifecycle and requirements, for Segment 1.6–1.7.
- [Organizing Command-Based Robot Projects](https://docs.wpilib.org/en/stable/docs/software/commandbased/organizing-command-based.html) — style guidance on package layout (`subsystems/`, `commands/`) so mentor and students use consistent conventions.
- [Binding Commands to Triggers](https://docs.wpilib.org/en/stable/docs/software/commandbased/binding-commands-to-triggers.html) — authoritative reference for `Trigger`, `onTrue`/`whileTrue`, used in Segment 1.8–1.9.
- [Joysticks](https://docs.wpilib.org/en/stable/docs/software/basic-programming/joystick.html) — background on `GenericHID` and controller classes, useful if students ask about non-Xbox controllers.
- [CommandXboxController (WPILib Java API)](https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/wpilibj2/command/button/CommandXboxController.html) — exact method signatures (`getLeftY()`, `.a()`, etc.) for Segment 1.8–1.9.
- [TimedRobot (WPILib Java API)](https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/wpilibj/TimedRobot.html) — API reference for the periodic-loop base class discussed in Segment 1.1–1.2.
- [WPILib Installation Guide](https://docs.wpilib.org/en/stable/docs/zero-to-robot/step-2/wpilib-setup.html) — pre-work reference to confirm every student has the WPILib VS Code install done before Segment 1.3.
- [Visual Studio Code Basics and the WPILib Extension](https://docs.wpilib.org/en/stable/docs/software/vscode-overview/vscode-basics.html) — general orientation to the WPILib-flavored VS Code environment.
- [Creating a Robot Program](https://docs.wpilib.org/en/stable/docs/software/vscode-overview/creating-robot-program.html) — step-by-step for the "New Project" wizard used live in Segment 1.3–1.4.
- [Introduction to Robot Simulation](https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/introduction.html) — background on what simulation does/doesn't model, for framing Segment 1.9.
- [Simulation Specific User Interface Elements](https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/simulation-gui.html) — reference for the Sim GUI panels (Joysticks tab, PWM outputs) used to verify success in Segment 1.9.

## Content Data Needed From Web Team

- **[Segment 1.1] Diagram — "The periodic loop":** A simple horizontal timeline/loop diagram
  showing a circular arrow labeled "every 20 ms" cycling through boxes: `robotPeriodic()` →
  `teleopPeriodic()` (or `autonomousPeriodic()` depending on mode) → back around. Purpose: make the
  "your code runs on a heartbeat" idea concrete before introducing command-based on top of it.
- **[Segment 1.2] Diagram — "TimedRobot vs. command-based layering":** A two-layer stack diagram:
  bottom layer box "TimedRobot (periodic callbacks)", top layer box "Command-Based (Subsystems +
  Commands + CommandScheduler)" with an arrow showing `robotPeriodic()` calling
  `CommandScheduler.getInstance().run()`. Purpose: reinforce that command-based is not a separate
  runtime, directly targeting the misconception called out in Segment 1.2.
- **[Segment 1.2] Callout (misconception box):** "Command-based isn't a different robot base class
  from TimedRobot — it's TimedRobot with a scheduler running inside robotPeriodic(). Don't think of
  these as two competing choices."
- **[Segment 1.3] Code snippet, target file `docs/snippets/lesson1/project-tree.txt`:** A plain-text
  directory tree of a freshly generated Command Robot template project (`src/main/java/frc/robot/`
  with `Main.java`, `Robot.java`, `RobotContainer.java`, `Constants.java`, `subsystems/`,
  `commands/`; plus `build.gradle`, `vendordeps/`, `.wpilib/wpilib_preferences.json`) for students
  to compare against their own generated project.
- **[Segment 1.3] Diagram — "New Project wizard walkthrough":** Annotated screenshot-style diagram
  (can be a labeled mockup, not a real screenshot) of the WPILib New Project Creator window, with
  callouts pointing at: Project Type dropdown, Template = "Command Robot", Project Name field, Team
  Number field, Base Folder picker, and a warning callout arrow pointing at "avoid OneDrive folders."
- **[Segment 1.3] Callout (warning box):** "Never create your project inside a OneDrive-synced
  folder (e.g., Desktop/Documents on a Windows account with OneDrive backup enabled) — file locking
  during sync breaks Gradle builds intermittently."
- **[Segment 1.6] Code snippet, target file `docs/snippets/lesson1/DriveSubsystem.java` (Java):**
  Full `DriveSubsystem extends SubsystemBase` class: two `PWMSparkMax` fields (ports e.g. 0 and 1),
  constructor wiring them up, `public void arcadeDrive(double forwardSpeed, double rotationSpeed)`
  computing left/right outputs via simple arithmetic (`left = forward + rotation`,
  `right = forward - rotation`, clamped to [-1, 1]), and a short comment noting
  `edu.wpi.first.wpilibj2.command.button` / `DifferentialDrive` as the "production" alternative.
- **[Segment 1.6] Code snippet, target file `docs/snippets/lesson1/ArcadeDriveCommand.java`
  (Java):** Full `ArcadeDriveCommand extends Command` class: fields for the `DriveSubsystem` and two
  `DoubleSupplier`s, constructor calling `addRequirements(driveSubsystem)`, `execute()` calling
  `driveSubsystem.arcadeDrive(forward.getAsDouble(), rotation.getAsDouble())`, `isFinished()`
  returning `false`.
- **[Segment 1.6] Callout (tip box):** "Keep subsystems 'dumb' — they own hardware and expose
  behavior methods. Commands (and RobotContainer) decide *when* and *with what values* to call
  those methods. This split is what lets the same DriveSubsystem be reused unchanged by teleop,
  autonomous, and PathPlanner-driven commands in later lessons."
- **[Segment 1.6] Diagram — "Subsystem/Command/Scheduler relationship":** Box-and-arrow diagram:
  `RobotContainer` box creates arrows to a `DriveSubsystem` box and an `ArcadeDriveCommand` box; the
  `ArcadeDriveCommand` box has an arrow labeled "addRequirements()" pointing at `DriveSubsystem`; a
  `CommandScheduler` box has arrows to/from both showing it calls `execute()` each loop and enforces
  the requirement lock.
- **[Segment 1.7] Callout (common-bug warning box):** "If your command ends immediately every tick,
  check `isFinished()` — it must return `false` for a continuously-running drive command. Returning
  `true` (or the default in some IDE-autocompleted stub) causes instant self-cancellation."
- **[Segment 1.8] Code snippet, target file `docs/snippets/lesson1/RobotContainer-bindings.java`
  (Java):** Excerpt of `RobotContainer`'s constructor/`configureBindings()` showing: instantiating
  `CommandXboxController driverController = new CommandXboxController(0);`, calling
  `driveSubsystem.setDefaultCommand(new ArcadeDriveCommand(driveSubsystem, () ->
  -driverController.getLeftY(), () -> driverController.getRightX()));`, and one
  `driverController.rightBumper().whileTrue(...)` binding.
- **[Segment 1.8] Callout (misconception box):** "configureBindings() runs once at startup — it
  wires up listeners, it does not re-run every loop. The scheduler is what re-checks each Trigger's
  condition every cycle, not your binding code."
- **[Segment 1.9] Diagram — "Sim GUI layout":** Labeled mockup of the WPILib Simulation GUI window
  showing the Robot State panel (Teleop/Autonomous/Disabled buttons), the Joysticks tab, and the PWM
  Outputs panel — with a callout pointing at where PWM output values will change as the student
  moves the stick.
- **[Segment 1.9] Interactive widget idea:** An embedded, simplified browser-based "virtual joystick
  + two motor bar-gauges" widget where dragging the virtual stick updates two bar values live using
  the same `left = forward + rotation / right = forward - rotation` arithmetic taught in Segment
  1.6 — lets students build intuition for arcade-drive math before/without needing the simulator
  running, and is reusable as a self-check on the page.
- **[Segment 1.10] Callout (tip box):** "Don't delete or restart this project before Lesson 2 —
  we'll open this exact DriveSubsystem again and add closed-loop control to it."

## Common Pitfalls / FAQ

- **Gradle sync hangs or fails on first project creation.** Usually a network/proxy issue on the
  first dependency download, or the project was created inside a OneDrive/Dropbox-synced folder.
  Fix: move the project outside any cloud-synced folder; retry with a stable network connection;
  as a last resort use "WPILib: Build Robot Code" from the command palette to force a re-sync.
- **Build fails with "cannot find symbol" for a new class.** Almost always a package
  declaration/folder mismatch — the `package frc.robot.subsystems;` line at the top of the file must
  match its actual folder path under `src/main/java/frc/robot/subsystems/`. Fix: check the package
  statement matches the file's location, or let VS Code's Java extension "Organize Imports" fix it.
- **Drivetrain command appears to do nothing in the simulator.** Most common causes, in order: (1)
  `isFinished()` returns `true`, so the command ends the instant it starts and control reverts to
  no-op; (2) the default command was never registered (`setDefaultCommand` call missing or on the
  wrong subsystem instance); (3) the Sim GUI's Joysticks tab isn't mapped to slot 0, so
  `CommandXboxController(0)` never sees input — check the "Joysticks" panel's system joystick
  assignment.
- **Motors move in the wrong direction, or turning is inverted.** Most controller Y axes report "up"
  as a negative value, and motor polarity depends on physical wiring — students should expect to
  negate an axis read (`-controller.getLeftY()`) and may need to flip a motor's `setInverted(true)`.
  This is expected and not a sign of broken code; treat it as a normal calibration step.
- **"Requirement" conflicts / one command cancels another unexpectedly.** If two different commands
  both call `addRequirements()` on the same subsystem and get scheduled at once (e.g., a default
  command and a button-bound command), WPILib cancels the older one rather than erroring. Fix:
  confirm only one command should reasonably want the subsystem at a time; use `whileTrue` (not
  `toggleOnTrue`) for hold-to-run behaviors so the default command resumes cleanly on release.
- **Xbox controller not detected / wrong port.** The Driver Station (or Sim GUI's Joysticks tab)
  assigns USB devices to numbered slots independently of `CommandXboxController`'s constructor
  argument — students must check which slot their controller landed in and match that port number
  in code, not assume it's always 0.
- **Confusing `Robot.java` for where robot logic goes.** Students coming from a "everything in
  main()" mental model sometimes try to add drivetrain logic directly into `Robot.java`'s periodic
  methods. Redirect them: in command-based projects, `Robot.java` should stay nearly untouched;
  behavior lives in Subsystems/Commands, wiring lives in `RobotContainer`.
