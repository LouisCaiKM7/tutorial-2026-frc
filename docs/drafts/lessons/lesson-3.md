# Lesson 3: IO Structure and Whole-Robot Programming

## Overview

This lesson steps back from tuning a single mechanism (Lesson 2) to structuring an entire competitive robot codebase. Students learn the IO/HAL (hardware abstraction layer) pattern used by modern competitive FRC teams — popularized by FRC 6328's AdvantageKit but useful with or without AdvantageKit itself — where every subsystem talks to hardware only through a small interface (`XyzIO`), a companion "inputs" struct (`XyzIOInputs`) that gets refreshed once per loop via `updateInputs()`, and one or more concrete implementations (real hardware, physics simulation, and — in advanced setups — log replay). The point isn't ceremony for its own sake: it's what makes a whole robot's worth of subsystems independently unit-testable, simulatable without a physical robot in the room, and swappable between "real" and "sim" with zero changes to command logic. **Scaffold for this lesson: a provided multi-subsystem project (drivetrain + at least one mechanism, e.g. an arm or flywheel) that follows the Lesson 2 pattern — subsystems calling motor-controller/vendor APIs directly, with no IO abstraction.** Students refactor these subsystems, including the closed-loop mechanism built in Lesson 2, into the IO interface + real implementation + sim implementation pattern, and along the way learn how to organize `Constants`, robot-wide state, and multiple subsystems into one coherent, competition-ready project layout. The `DriveIO`/`DriveIOInputs` interface built here is deliberately generic: Lesson 4 extends this exact drivetrain IO to run PathPlannerLib autonomous routines against the sim implementation, and Lesson 5 adds a `VisionIO` built on the identical pattern, treating a camera as "just another IO-abstracted sensor."

**Learning objectives** — by the end of this lesson, a student can:

- Explain, in their own words, why direct hardware calls inside a subsystem make simulation and testing hard, and what problem the IO pattern solves.
- Write an `XyzIO` interface with an `XyzIOInputs` class (using either plain fields or WPILib's `@AutoLog`-style pattern) and an `updateInputs(XyzIOInputs inputs)` method.
- Implement a "real" IO class that wraps a vendor motor controller (TalonFX or SPARK MAX) and populates the inputs object each cycle.
- Implement a "sim" IO class that wraps a WPILib physics sim class (`DCMotorSim`, `FlywheelSim`, or `DifferentialDrivetrainSim`) and populates the same inputs object.
- Refactor an existing subsystem (from a Lesson-2-style direct-hardware-call implementation) to depend on the IO interface instead of a concrete hardware class, with hardware vs. sim selected once, centrally, based on `RobotBase.isReal()`.
- Organize a multi-subsystem project's `Constants` (per-subsystem nested classes or separate files) and explain what robot-wide state (e.g. an enum-based `RobotState` or superstructure state) is for and when to reach for it.
- Run the refactored project in simulation (`WPILib: Simulate Robot Code`) and observe the mechanism responding to commands with no physical robot attached.

**Prerequisites from prior lessons:**

- Lesson 1 §Subsystems and §RobotContainer — the `Subsystem`/`Command` split and where subsystems are instantiated and wired up.
- Lesson 2 §Velocity/Position Control — a working closed-loop subsystem (PID and/or Motion Magic) making direct vendor API calls; this lesson takes that exact subsystem and makes it simulatable.
- Lesson 2 §Motor Controller APIs — familiarity with either the CTRE Phoenix 6 or REV SPARK APIs, since the "real" IO implementation is a thin wrapper around exactly those calls.

## Session Agenda (Timed)

Total session length: **165 minutes**.

| # | Segment | Type | Start–End | Duration |
|---|---|---|---|---|
| 3.1 | Why direct hardware calls don't scale | [LECTURE] | [0:00–0:12] | 12 min |
| 3.2 | The IO pattern: interface, inputs, updateInputs | [LECTURE] | [0:12–0:30] | 18 min |
| 3.3 | Live demo: refactoring a subsystem to IO | [DEMO] | [0:30–0:48] | 18 min |
| 3.4 | Break | [BREAK/CHECKPOINT] | [0:48–0:58] | 10 min |
| 3.5 | Hands-on: write the IO interface + real impl | [HANDS-ON] | [0:58–1:26] | 28 min |
| 3.6 | Hands-on: write the sim impl, wire into subsystem | [HANDS-ON] | [1:26–1:54] | 28 min |
| 3.7 | Checkpoint: run in simulation | [BREAK/CHECKPOINT] | [1:54–2:02] | 8 min |
| 3.8 | Whole-robot structure: Constants, RobotState, multi-subsystem layout | [LECTURE] | [2:02–2:20] | 18 min |
| 3.9 | Hands-on: apply IO pattern to second subsystem + organize Constants | [HANDS-ON] | [2:20–2:40] | 20 min |
| 3.10 | Wrap-up, simulation-first philosophy, Q&A | [LECTURE] | [2:40–2:45] | 5 min |

**Total: 12 + 18 + 18 + 10 + 28 + 28 + 8 + 18 + 20 + 5 = 165 min.**

## Segment Details

### Segment 3.1: Why direct hardware calls don't scale ([LECTURE], 12 min)

- **Talking points:**
  - Recap Lesson 2's subsystem: it calls `talonFX.setControl(...)` or `sparkClosedLoopController.setReference(...)` directly inside subsystem methods. That's fine for one mechanism learned in isolation — it breaks down at "whole robot" scale.
  - Three concrete pain points to walk through on the projector: (1) you cannot unit-test subsystem logic without a roboRIO or simulated hardware object physically constructed inside the subsystem; (2) swapping "am I on hardware or in sim" requires `if (RobotBase.isReal())` branches sprinkled through every subsystem instead of one place; (3) logging/replay tooling (AdvantageKit-style) needs every piece of hardware-derived data to flow through one chokepoint so it can be recorded — direct calls scattered through command logic can't be intercepted.
  - **Analogy:** a subsystem that calls the motor controller directly is like a recipe that says "reach into whichever fridge is physically in front of you" — it works in your kitchen, but hand it to someone with a different fridge (sim) or ask them to replay yesterday's shopping trip (log replay) and the recipe breaks. An IO interface is the recipe saying "get ingredients from `pantry.getEggs()`" — the pantry can be a real fridge, a mock, or a replay of what was in the fridge last Tuesday.
  - **Misconception to preempt:** "This is only useful for teams doing advanced logging/AdvantageKit, so we don't need it." Push back: the IO split pays for itself the moment you want simulation to work well for *any* subsystem, which is true for every team building autonomous (Lesson 4) — you don't need to adopt AdvantageKit's logging framework to benefit from the interface-and-swap pattern itself.
  - Preview: by end of session, the Lesson-2 subsystem will take an `XyzIO` in its constructor instead of constructing a `TalonFX`/`SparkMax` itself, and `RobotContainer` will decide real-vs-sim in exactly one place.

### Segment 3.2: The IO pattern: interface, inputs, updateInputs ([LECTURE], 18 min)

- **Talking points:**
  - Introduce the three pieces, using a flywheel or drive example on slides:
    1. **`XyzIOInputs`** — a small class (or `@AutoLog`-annotated class if using AdvantageKit's logging) with plain public fields for every piece of data the subsystem reads from hardware: `velocityRadPerSec`, `appliedVolts`, `currentAmps`, `positionRad`, etc.
    2. **`XyzIO` interface** — declares `void updateInputs(XyzIOInputs inputs)` (fills in the inputs struct from whatever hardware/sim backs this implementation) plus any output methods the subsystem needs, e.g. `void setVoltage(double volts)`, `void setVelocity(double radPerSec)`. Give methods **default (no-op) bodies** in the interface so implementations only override what they actually support.
    3. **Implementations** — `XyzIOReal` wraps the vendor object (`TalonFX`, `SparkMax`) and, in `updateInputs`, reads its sensors into the fields; `XyzIOSim` wraps a WPILib physics sim object (`DCMotorSim`/`FlywheelSim`/`DifferentialDrivetrainSim`) and does the same from simulated state.
  - Walk through the subsystem's new shape: it holds an `XyzIO io` and an `XyzIOInputs inputs = new XyzIOInputs()` field, calls `io.updateInputs(inputs)` once per `periodic()`, and reads `inputs.velocityRadPerSec` etc. for all subsequent logic — **never reaching back into `io` for raw sensor reads outside of `updateInputs`.**
  - Explain the constructor-injection wiring: `RobotContainer` decides `new Flywheel(RobotBase.isReal() ? new FlywheelIOReal(...) : new FlywheelIOSim())` — this is the *one* place hardware-vs-sim is decided for that subsystem.
  - **Analogy:** the inputs struct is like a dashboard cluster in a car — the engine (real hardware) or a driving simulator (sim) both agree to fill in the same speedometer/fuel-gauge/tachometer readout format, and the driver (subsystem logic) only ever looks at the dashboard, never pops the hood mid-drive.
  - **Misconception to preempt:** "The sim implementation has to perfectly predict real robot behavior." It doesn't — it has to be *close enough* to validate control logic (does my PID overshoot, does my command sequence finish in a sane amount of time), not to be a bit-perfect physical twin. Perfect fidelity is a non-goal; usefulness for catching logic bugs before deploying to hardware is the goal.
  - Note the AdvantageKit-specific extension (mention only, not required): `@AutoLog` codegens `toLog`/`fromLog` for the inputs class so a third implementation, "replay," can feed inputs from a recorded log file instead of live hardware or sim — same interface, third implementation, zero subsystem changes.

### Segment 3.3: Live demo — refactoring a subsystem to IO ([DEMO], 18 min)

- **Talking points / demo script:**
  - Mentor shares screen with the provided scaffold's existing closed-loop subsystem (e.g. `Flywheel.java`) that currently constructs a `TalonFX` directly in its constructor and calls `setControl` directly in a `setVelocity` method.
  - Step 1: create `FlywheelIO.java` interface with `FlywheelIOInputs` inner/nested class (fields: `velocityRadPerSec`, `appliedVolts`, `currentAmps`) and methods `updateInputs`, `setVoltage`, `setVelocity` (all default no-op).
  - Step 2: create `FlywheelIOReal.java` implementing `FlywheelIO`, constructor takes a CAN ID, builds the `TalonFX` internally, and `updateInputs` reads `getVelocity().getValueAsDouble()` etc. into the passed-in inputs object.
  - Step 3: edit `Flywheel.java` (the subsystem) to accept a `FlywheelIO io` constructor argument instead of building hardware itself, add an `inputs` field, and call `io.updateInputs(inputs)` at the top of `periodic()`.
  - Step 4: update `RobotContainer` to pass `new FlywheelIOReal(Constants.FLYWHEEL_CAN_ID)` into the subsystem constructor.
  - Explicitly point out: at this checkpoint the robot behaves **identically to before** — this step is a pure refactor with no behavior change, which is exactly what makes it safe to do to a competition codebase mid-season.
  - Pause for questions before moving to hands-on, since students will do steps 1-4 themselves next.

### Segment 3.4: Break ([BREAK/CHECKPOINT], 10 min)

- No content — logistical break. Mentor should circulate and pre-check that everyone's scaffold builds before the hands-on block starts.

### Segment 3.5: Hands-on — write the IO interface + real impl ([HANDS-ON], 28 min)

- **Starter scaffold:** the provided multi-subsystem project with direct-hardware-call subsystems (no IO classes exist yet), including the Lesson-2-style closed-loop mechanism subsystem.
- **Task steps:**
  1. Create the `XyzIO` interface (student's mechanism — flywheel, arm, or elevator depending on scaffold variant) with an `XyzIOInputs` static nested class holding at minimum: applied voltage, current draw, and the primary control variable (velocity or position).
  2. Add `updateInputs(XyzIOInputs inputs)`, `setVoltage(double volts)`, and the closed-loop setpoint method (`setVelocity`/`setPosition`) to the interface, each with a default no-op body.
  3. Create `XyzIOReal` implementing the interface, moving the existing vendor-object construction and control calls from the subsystem into this class.
  4. Update the subsystem class to take `XyzIO io` via constructor injection, store an `inputs` instance, and call `io.updateInputs(inputs)` in `periodic()` before any other logic.
  5. Update `RobotContainer` to construct the subsystem with `new XyzIOReal(...)`.
- **Success criteria:** project builds (`./gradlew build` or VS Code "Build Robot Code") with zero errors; deploying to real hardware (or running with hardware attached, if available) produces identical behavior to the pre-refactor subsystem — same command bindings, same closed-loop behavior. No sim implementation exists yet at this checkpoint, so `RobotBase.isReal()` branching is not expected yet.

### Segment 3.6: Hands-on — write the sim impl, wire into subsystem ([HANDS-ON], 28 min)

- **Starter scaffold:** continues directly from Segment 3.5's work (real IO implementation in place).
- **Task steps:**
  1. Create `XyzIOSim` implementing the same `XyzIO` interface, backed by the appropriate WPILib physics sim class: `FlywheelSim` for a flywheel/shooter, `SingleJointedArmSim` for an arm, `ElevatorSim` for an elevator, or `DCMotorSim` as a generic fallback.
  2. In `XyzIOSim.updateInputs`, call the sim object's `update(0.02)` (or use the periodic loop's known dt) then populate the inputs fields from the sim object's getters (e.g. `sim.getAngularVelocityRadPerSec()`).
  3. Implement `setVoltage`/`setVelocity`/`setPosition` on the sim side to drive the physics sim object (e.g. `sim.setInputVoltage(volts)`), matching the same closed-loop behavior (PID/Motion Magic) as the real implementation — remind students that if the subsystem's PID logic lives in the subsystem or IO's real class only, sim needs equivalent handling (either a software PID controller run in `XyzIOSim`, or, if using CTRE Phoenix 6, its simulation `SimState` — check which pattern the scaffold uses and follow its convention).
  4. Wire `RobotContainer` to choose implementation once: `new Xyz(RobotBase.isReal() ? new XyzIOReal(...) : new XyzIOSim())`.
  5. Launch simulation via the WPILib extension's "Simulate Robot Code" command, open the Sim GUI, and command the mechanism (via a bound joystick button or the Sim GUI's manual input) to confirm it moves.
- **Success criteria:** with no robot/hardware attached, running `WPILib: Simulate Robot Code` starts without errors; commanding the subsystem to a velocity/position setpoint in the Sim GUI shows the simulated mechanism's telemetry (velocity/position graph or dashboard value) approach and hold that setpoint, mirroring the closed-loop behavior tuned in Lesson 2.

### Segment 3.7: Checkpoint — run in simulation ([BREAK/CHECKPOINT], 8 min)

- Mentor walks the room; each student demonstrates their mechanism responding correctly in the Sim GUI (setpoint commanded → simulated value converges). This is a hard gate before moving to Segment 3.8/3.9 — students who aren't there yet should keep working with mentor help while others take a short breather.
- Verification checklist for mentor: (1) sim launches without exceptions in the console, (2) `RobotBase.isReal()` returns false and the `XyzIOSim` path is confirmed active (add a temporary print or check via debugger/log if unsure), (3) commanding a setpoint produces visible convergence in Sim GUI or a graph, not a flat line or divergence.

### Segment 3.8: Whole-robot structure — Constants, RobotState, multi-subsystem layout ([LECTURE], 18 min)

- **Talking points:**
  - Zoom out from one subsystem to the whole project. Show the target file tree on a slide:
    ```
    src/main/java/frc/robot/
      Robot.java
      RobotContainer.java
      Constants.java
      RobotState.java            (optional, for shared robot-wide state)
      subsystems/
        drive/  DriveIO.java  DriveIOReal.java  DriveIOSim.java  Drive.java
        flywheel/  FlywheelIO.java  FlywheelIOReal.java  FlywheelIOSim.java  Flywheel.java
      commands/
        ...
    ```
  - **Constants organization:** for a multi-subsystem project, one flat `Constants` class becomes unwieldy. Recommend nested static classes per subsystem (`Constants.DriveConstants`, `Constants.FlywheelConstants`) or, for larger codebases, one constants file per subsystem package. Emphasize: constants are compile-time values (CAN IDs, gear ratios, PID gains as a starting point) — not runtime-tunable values, which belong on a dashboard (`SmartDashboard`/`Shuffleboard`/AdvantageKit's `LoggedTunableNumber`), a topic to flag but not deep-dive here.
  - **RobotState / robot-wide state:** introduce the idea (without over-engineering it) of a small class or enum holding cross-subsystem state that multiple subsystems or commands need to agree on — e.g. "are we currently in climb mode," or a shared robot pose. Contrast with keeping all state local to each subsystem: robot state is for things that are genuinely shared, not a dumping ground.
  - Discuss where sim-vs-real selection happens for a whole robot: typically once, in `RobotContainer`'s constructor, per subsystem, using `RobotBase.isReal()` (or `Robot.isReal()` / `Robot.isSimulation()`).
  - **Analogy:** `Constants` nested by subsystem is like labeled drawers in a shop's toolbox rather than one giant bin — anyone on the team can find the drivetrain's gear ratio without reading the whole file. `RobotState` is the shop's whiteboard — used for the few things everyone in the shop needs to see, not for every individual tool's location.
  - **Misconception to preempt:** "Every subsystem needs to read/write RobotState." Most subsystems need zero shared state — reach for `RobotState` only when two or more independent subsystems/commands genuinely need to coordinate (e.g. drivetrain heading feeding a turret subsystem's targeting math). Overusing shared state re-creates the "everything is global" problem command-based was designed to avoid (callback to Lesson 1).
  - Tie back to the forward-looking hook: this exact `DriveIO`/`DriveIOInputs` shape, once built for the drivetrain, is what Lesson 4 hands a PathPlannerLib `AutoBuilder` — the trajectory follower just calls the same subsystem/IO methods the joystick-driven teleop commands already call. Lesson 5's `VisionIO` will look structurally identical: an interface, an inputs struct with fields like `hasTarget`/`txDegrees`/`estimatedPoseMeters`, a real implementation (NetworkTables/Limelight), and a sim implementation.

### Segment 3.9: Hands-on — apply IO pattern to second subsystem + organize Constants ([HANDS-ON], 20 min)

- **Starter scaffold:** the project as left at the end of Segment 3.7 (one subsystem fully IO-refactored with real + sim).
- **Task steps:**
  1. Pick the scaffold's second subsystem (e.g. drivetrain, or a second mechanism) and repeat the Segment 3.5/3.6 refactor: interface, inputs, real impl, sim impl, constructor injection in `RobotContainer`.
  2. Reorganize `Constants.java` into nested per-subsystem static classes (or per-subsystem files, mentor's preference) so each subsystem's constants are grouped and named consistently (`DriveConstants.kCanIdLeft`, `FlywheelConstants.kFlywheelGearRatio`, etc.), updating references throughout the project.
  3. (Stretch goal, if time remains) Add a minimal `RobotState` class holding one genuinely shared value (e.g. a boolean "isClimbing" flag or a shared heading) and have one command read it.
- **Success criteria:** project builds cleanly; both subsystems now construct their IO implementation based on `RobotBase.isReal()`; running in simulation shows both mechanisms responding to commands; `Constants` no longer has one flat namespace of unrelated fields — every constant lives under its owning subsystem's nested class/file.

### Segment 3.10: Wrap-up — simulation-first philosophy, Q&A ([LECTURE], 5 min)

- **Talking points:**
  - Recap the day: the IO pattern isn't about following a trend — it directly buys three things competitive teams need: subsystems testable without hardware, sim/real parity so bugs get caught before a robot is on the field, and (if a team later adopts full logging) drop-in log replay debugging.
  - State the "simulation-first" philosophy explicitly: write and validate a subsystem's *logic* in sim before ever deploying to real hardware, especially for anything involving autonomous sequencing (Lesson 4) or vision-driven behavior (Lesson 5) where field time is scarce and expensive.
  - Preview Lesson 4: the drivetrain's `DriveIO`/`DriveIOSim` built (or extended) from today's pattern is exactly what a PathPlannerLib autonomous routine will drive in simulation, with no field or physical robot required to iterate on autos.
  - Open floor for questions; common one to anticipate: "do we have to use AdvantageKit to do this?" — no, the IO-interface-and-swap pattern is plain Java/WPILib and works standalone; AdvantageKit adds optional logging/replay on top of the same shape.

## Reference Links

- [AdvantageKit — IO Interfaces](https://docs.advantagekit.org/data-flow/recording-inputs/io-interfaces/) — the canonical write-up of the exact IO interface / inputs / `updateInputs` pattern this lesson teaches; consult when writing the `XyzIO`/`XyzIOInputs` scaffolding.
- [AdvantageKit — What is AdvantageKit?](https://docs.advantagekit.org/getting-started/what-is-advantagekit/) — background/motivation if a student asks why this pattern exists beyond "because a mentor said so."
- [AdvantageKit — Differential Drive Template](https://docs.advantagekit.org/getting-started/template-projects/diff-drive-template/) — a full reference project showing `DriveIO` structured for a differential drivetrain, useful as a model when extending to Lesson 4.
- [AdvantageScope](https://docs.advantagescope.org/) — the companion telemetry/log-viewing app; useful once students want to visualize simulated or logged subsystem data beyond the basic Sim GUI.
- [WPILib — Introduction to Robot Simulation](https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/introduction.html) — how to enable desktop support and launch `Simulate Robot Code`; needed before Segment 3.6's hands-on will work.
- [WPILib — Physics Simulation with WPILib](https://docs.wpilib.org/en/stable/docs/software/wpilib-tools/robot-simulation/physics-sim.html) — reference for `FlywheelSim`, `SingleJointedArmSim`, `ElevatorSim`, `DCMotorSim`, `DifferentialDrivetrainSim` used inside `XyzIOSim` implementations.
- [WPILib — Structuring a Command-Based Robot Project](https://docs.wpilib.org/en/stable/docs/software/commandbased/structuring-command-based-project.html) — baseline project layout this lesson extends with `subsystems/<name>/` packages containing IO classes.
- [WPILib — Organizing Command-Based Robot Projects](https://docs.wpilib.org/en/stable/docs/software/commandbased/organizing-command-based.html) — additional guidance on package layout for larger, multi-subsystem projects, relevant to Segment 3.8/3.9.
- [CTRE Phoenix 6 — Introduction to Simulation](https://v6.docs.ctr-electronics.com/en/stable/docs/api-reference/simulation/simulation-intro.html) — `SimState` API for TalonFX-based `XyzIOSim` implementations, if the scaffold uses CTRE hardware.
- [REV — Simulation Getting Started (REVLib)](https://docs.revrobotics.com/revlib/spark/sim/simulation-getting-started) — SPARK MAX/Flex `Sim` classes and `.iterate()` usage, if the scaffold uses REV hardware.

## Content Data Needed From Web Team

- **Segment 3.1 — diagram:** "Before" architecture diagram: a box labeled `Subsystem` with arrows going directly into a box labeled `TalonFX`/`SparkMax` (vendor hardware), and a separate disconnected box labeled `Simulation` with a red X showing it cannot connect to the subsystem. Caption: "Direct hardware calls have no seam for sim/replay to plug into."
- **Segment 3.2 — diagram:** "After" architecture diagram: `Subsystem` box → arrow to `XyzIO` interface box → forks into three boxes (`XyzIOReal`, `XyzIOSim`, greyed-out optional `XyzIOReplay`), each with an arrow back into a shared `XyzIOInputs` box that feeds back into `Subsystem`. Caption should emphasize the single chokepoint (`updateInputs`).
- **Segment 3.2 — code snippet**, target filename `FlywheelIO.java`: the interface with `FlywheelIOInputs` nested class (fields: `velocityRadPerSec`, `appliedVolts`, `currentAmps`) and default no-op methods `updateInputs(FlywheelIOInputs inputs)`, `setVoltage(double volts)`, `setVelocity(double velocityRadPerSec)`. Java, ~20 lines.
- **Segment 3.2 — callout box (tip):** "Give every IO interface method a default no-op body (`default void setVoltage(double volts) {}`). That way a sim or replay implementation that doesn't support a given output simply does nothing, instead of every implementation being forced to implement every method."
- **Segment 3.2 — callout box (misconception warning):** "Sim does not need to perfectly match real robot physics. It needs to be close enough to validate your command logic and control tuning direction — not to be a digital twin."
- **Segment 3.3 — code snippet**, target filename `FlywheelIOReal.java`: real implementation wrapping a `TalonFX`, constructor takes CAN ID, `updateInputs` reads `getVelocity()`, `getMotorVoltage()`, `getStatorCurrent()` into the inputs fields. Java, ~25 lines.
- **Segment 3.3 — code snippet**, target filename `Flywheel.java` (before/after diff style): show the subsystem before (constructs `TalonFX` directly) and after (constructor takes `FlywheelIO io`, has `FlywheelIOInputs inputs` field, calls `io.updateInputs(inputs)` in `periodic()`). Java, ~15 lines each side, ideally rendered as a side-by-side or diff view.
- **Segment 3.6 — code snippet**, target filename `FlywheelIOSim.java`: sim implementation wrapping `FlywheelSim`, `updateInputs` calls `sim.update(0.02)` then reads `sim.getAngularVelocityRadPerSec()`/`sim.getCurrentDrawAmps()` into inputs; `setVoltage` calls `sim.setInputVoltage(volts)`. Java, ~25 lines.
- **Segment 3.6 — code snippet**, target filename `RobotContainer.java` (excerpt): the constructor line selecting implementation: `flywheel = new Flywheel(RobotBase.isReal() ? new FlywheelIOReal(Constants.FlywheelConstants.kMotorId) : new FlywheelIOSim());`. Java, ~5 lines.
- **Segment 3.6 — interactive widget idea:** an embedded "predict the graph" quiz — show a velocity-vs-time setpoint step input and ask students to sketch/select which of 3-4 candidate response curves (underdamped/overshooting, critically damped, overdamped/sluggish, diverging) matches a poorly-tuned vs. well-tuned sim response, reinforcing Lesson 2 content in the sim context.
- **Segment 3.7 — callout box (tip):** "If the Sim GUI shows a flat line at zero when you command a setpoint, the most common cause is that `RobotContainer` is still constructing the `...IOReal` variant even though `RobotBase.isReal()` is false in simulation — double check the ternary."
- **Segment 3.8 — diagram:** whole-project file tree diagram exactly as shown in the segment's talking points (Robot.java, RobotContainer.java, Constants.java, RobotState.java, subsystems/drive/*, subsystems/flywheel/*, commands/). Render as a folder-tree graphic.
- **Segment 3.8 — code snippet**, target filename `Constants.java`: nested static class pattern, e.g. `public final class Constants { public static final class DriveConstants { public static final int kLeftMotorId = 1; ... } public static final class FlywheelConstants { ... } }`. Java, ~20 lines.
- **Segment 3.8 — callout box (misconception warning):** "RobotState is not a dumping ground for every subsystem's internal fields. Only put something there if two or more independent subsystems/commands genuinely need to read or coordinate on it."
- **Segment 3.9 — callout box (tip):** "Refactor one subsystem completely (interface, real, sim, wiring) before starting the second. Half-refactored subsystems are hard to debug because you can't tell if a bug is in the IO split or the original logic."
- **Segment 3.10 — pull-quote / callout (concept emphasis):** "Simulation-first: validate logic in sim before it ever touches a real robot — field/hardware time is the scarcest resource on a competitive team."

## Common Pitfalls / FAQ

- **Sim shows a flat line / mechanism doesn't move at all.** Almost always `RobotContainer` is still instantiating the `...IOReal` class regardless of `RobotBase.isReal()`, or the ternary condition is inverted. Double-check the constructor wiring line.
- **"Cannot resolve symbol" after moving hardware construction into the IO class.** Students often forget to remove the now-duplicate `TalonFX`/`SparkMax` field from the subsystem class itself, or forget to update imports after moving code between files.
- **Inputs appear to update in sim but the value is always zero or NaN.** Check that `sim.update(dt)` is actually being called inside `updateInputs` before reading values from the sim object — a common mistake is reading sim state before advancing the simulation timestep.
- **PID/Motion Magic behaves differently (or not at all) in sim vs. real.** If closed-loop control lives inside the vendor's real hardware (e.g. TalonFX's onboard Motion Magic), the sim implementation needs its own equivalent control loop (either a software `PIDController` run inside `XyzIOSim`, or, for CTRE devices, driving the `TalonFXSimState` correctly) — the two implementations are not automatically equivalent just because they share an interface.
- **Constants reorganization breaks half the project's imports.** When splitting a flat `Constants` into nested classes, do it with an IDE-assisted rename/refactor rather than manual find-and-replace, and rebuild immediately after each subsystem's constants are moved rather than moving everything at once.
- **Forgetting to call `io.updateInputs(inputs)` in `periodic()`.** If this line is missing or misplaced (e.g. called conditionally), the subsystem silently reads stale data. It should be the first thing `periodic()` does, unconditionally, every cycle.
- **Desktop support not enabled, so "Simulate Robot Code" fails to start.** Verify desktop support is enabled for the project (VS Code command palette → "WPILib: Change Desktop Support Enabled Setting") before troubleshooting anything else about the sim implementation itself.
- **Confusing `RobotBase.isReal()` with `DriverStation.isEnabled()`.** The former distinguishes hardware vs. simulation (decided once, at startup, used for IO selection); the latter distinguishes enabled vs. disabled robot state (changes constantly during a match). Using the wrong one for IO selection leads to very confusing bugs.
