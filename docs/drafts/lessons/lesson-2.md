# Lesson 2: Closed-Loop Control

## Overview
Lesson 1 got a subsystem moving with raw percent-output ("open-loop") control — push a joystick, motor spins proportionally, nothing more. Lesson 2 teaches students to make a mechanism hit and hold a *specific* velocity or position on its own, using PID control and CTRE's Motion Magic trapezoidal profiling, via both REV (SPARK MAX/Flex) and CTRE (TalonFX/Phoenix 6) motor controller APIs. This is the single most load-bearing skill in competitive FRC programming: nearly every mechanism on a real robot (drivetrain, arm, elevator, shooter, turret) is ultimately "make this thing go to/hold X" and closed-loop control is how. It also sets up Lesson 4 directly: autonomous path following is closed-loop control where the setpoint comes from a trajectory sampler instead of a human driver or programmer — the PID/Motion Magic intuition built here is reused, not replaced, later in the course.

**Scaffold for this lesson:** students are given a provided project (continuing from Lesson 1's project shape) with one drive-like or arm-like subsystem already stubbed — a motor controller object is constructed and wired into a `Subsystem` class exactly as in Lesson 1, but it currently only exposes an open-loop `setOutput(double percent)`-style method. **One deliberate, mentor-narrated change from Lesson 1:** Lesson 1 used `PWMSparkMax` motor controllers specifically because they need no CAN bus/vendor configuration to move something in sim on day one. Closed-loop PID and Motion Magic/MAXMotion both run *onboard a CAN-based smart motor controller* (CTRE TalonFX or REV SPARK MAX/Flex), not over PWM — so this lesson's scaffold swaps the subsystem's motor controller field from `PWMSparkMax` to a CAN-based `TalonFX`/`SparkMax` object, with everything else about the subsystem/command shape unchanged. Call this swap out explicitly at the start of the lesson (see Segment 2.1) so students don't think their Lesson 1 code was "wrong" — PWM was the right choice for lesson 1's goal, CAN is the right choice for this lesson's goal. Students add closed-loop velocity and position control to this existing subsystem; they do not create a new subsystem from scratch.

Learning objectives — by the end of this lesson, a student can:
- Explain what a PID controller computes each loop iteration (P/I/D terms from a setpoint and measured value) and describe, in plain language, what increasing each gain does to the response.
- Tune a velocity control loop and a position control loop on a simulated mechanism by hand, recognizing oscillation (P/D too high or low), steady-state error (needs I or better feedforward), and overshoot.
- Configure and command CTRE Motion Magic (trapezoidal profile: cruise velocity, acceleration, jerk) on a TalonFX, and explain why it's preferable to raw position PID for most mechanisms.
- Use both the REV (SPARK MAX/Flex `ClosedLoopController`) and CTRE (TalonFX `Slot0Configs` + `PositionVoltage`/`VelocityVoltage`/`MotionMagicVoltage`) APIs to configure gains and command a closed-loop setpoint.
- Add feedforward (`SimpleMotorFeedforward`/`ArmFeedforward` or vendor-native feedforward terms) to reduce reliance on integral gain.

Prerequisites from prior lessons: Lesson 1 §"Subsystems and Commands" (the subsystem/command pattern and periodic loop), Lesson 1 §"Basic Input" (so students already have a way to trigger commands from a controller button, used here to trigger "go to setpoint" commands).

## Session Agenda (Timed)

Total session length: **165 minutes**.

| # | Segment | Type | Time |
|---|---|---|---|
| 2.1 | Welcome back + why open-loop isn't enough | [LECTURE] | [0:00–0:10] (10 min) |
| 2.2 | PID intuition from first principles | [LECTURE] | [0:10–0:35] (25 min) |
| 2.3 | Live demo: tuning a velocity loop in simulation | [DEMO] | [0:35–0:55] (20 min) |
| 2.4 | Hands-on: tune your own velocity loop | [HANDS-ON] | [0:55–1:20] (25 min) |
| 2.5 | Break | [BREAK/CHECKPOINT] | [1:20–1:30] (10 min) |
| 2.6 | Position control + the overshoot problem | [LECTURE] | [1:30–1:45] (15 min) |
| 2.7 | Motion Magic: motion profiling without the math | [LECTURE] | [1:45–2:05] (20 min) |
| 2.8 | Live demo: Motion Magic on a simulated arm | [DEMO] | [2:05–2:20] (15 min) |
| 2.9 | Hands-on: implement Motion Magic position control | [HANDS-ON] | [2:20–2:50] (30 min) |
| 2.10 | Checkpoint: compare REV vs CTRE side-by-side | [BREAK/CHECKPOINT] | [2:50–3:00] (10 min) |
| 2.11 | Wrap-up + preview of Lesson 3 | [LECTURE] | [3:00–3:05] (5 min) |

(Sums to 165 min / 2h45m — mentors with a full 3-hour block should extend segments 2.4 and 2.9 by ~5-10 min each rather than adding new content.)

## Segment Details

### Segment 2.1: Welcome back + why open-loop isn't enough ([LECTURE], 10 min)
- Housekeeping first: point out that today's scaffold swaps Lesson 1's `PWMSparkMax` motor controller for a CAN-based `TalonFX`/`SparkMax`. Explain why: Lesson 1 deliberately used PWM because it needs zero CAN/vendor setup to get something moving in sim; today's closed-loop control (PID, Motion Magic, MAXMotion) runs *onboard* a CAN-connected smart motor controller, which PWM controllers don't support. This isn't a correction of Lesson 1 — it's a new tool for a new job.
- Recap: in Lesson 1 we wrote `setOutput(percent)` — the motor spins at whatever speed the battery/friction/load happen to produce for that percent output. That's **open-loop**: no feedback, no correction.
- Concrete problem to motivate the lesson: "I command 50% output on my shooter wheel. As the battery sags over a match, or as a different game piece adds drag, 50% produces a *different* actual RPM each time. If shooter RPM determines shot distance, that's a miss." This grounds the whole lesson in a real, felt need rather than an abstract algorithm.
- Define **closed-loop control**: continuously measure the actual output (velocity, position), compare it to a desired setpoint, and adjust the command based on the error, every loop iteration (every ~20ms on a `TimedRobot`).
- Analogy to introduce early: cruise control in a car. You don't hold the gas pedal at a fixed position going uphill and downhill — the car (or you) constantly senses actual speed vs. desired speed and adjusts throttle. That's a closed loop; open-loop would be "hold the pedal at exactly 40% forever."
- Misconception to preempt: "closed-loop control happens in software running on the roboRIO, always." In fact modern motor controllers (TalonFX, SPARK MAX/Flex) run the PID loop *on the motor controller itself* at a much higher rate than the roboRIO's main loop — the roboRIO just sends a setpoint. Flag this now so segment 2.3/2.6 API discussion makes sense.

### Segment 2.2: PID intuition from first principles ([LECTURE], 25 min)
- Build up P, I, D one at a time rather than all at once, each with an intuition, a formula, and a failure mode:
  - **P (Proportional)**: output contribution = `kP * error`, where `error = setpoint - measurement`. "The farther off you are, the harder you push back toward the target." Failure mode: too small → sluggish, never quite gets there fast; too large → overshoots and oscillates (think of overcorrecting a steering wheel).
  - **I (Integral)**: output contribution = `kI * (running sum of error over time)`. Purpose: eliminate steady-state error that pure P leaves behind (e.g., an arm that P-control alone can't quite hold up against gravity — there's always a small residual error, and I "remembers" that persistent error and keeps nudging). Failure mode: **integral windup** — if the mechanism is physically stuck (hits a hard stop, or hasn't started moving yet) the accumulated error grows unbounded and causes a violent overshoot once released. Explicitly call this out as the #1 "why did my robot arm slam into the hardstop" bug.
  - **D (Derivative)**: output contribution = `kD * (rate of change of error)`. Purpose: damping — resists fast changes, smooths out oscillation from an aggressive P term. Failure mode: amplifies sensor noise (derivative of a noisy signal is very noisy), causing jittery output; usually needed less than students expect for velocity loops, more for position loops.
- Present the standard tuning heuristic as a recipe students will use hands-on: start with kI=kD=0. Raise kP until the system responds quickly but starts to oscillate, then back off ~10-20%. Add kD to damp remaining oscillation. Only add kI if there's a persistent steady-state error that kD/kP cannot remove (and cap/reset it to avoid windup).
- Explicitly distinguish **velocity control** ("hold a speed" — e.g., shooter wheel, drivetrain velocity for path following) from **position control** ("go to and hold a position" — e.g., arm angle, elevator height) as two different loop applications using the same PID math, since students will implement one of each today.
- Misconception to preempt: "the PID gains are universal constants I can look up." Gains are mechanism- and unit-specific (they depend on gear ratio, mass/inertia, sensor units) — every mechanism needs to be tuned from scratch, and gains from one robot's shooter won't transfer to another's.
- Briefly define **feedforward** here (expanded on in 2.7/2.9): a term computed directly from the *desired* motion (e.g., "this much voltage is needed just to hold an arm against gravity, before any error-based correction") rather than from error. Feedforward reduces the burden on the PID terms (especially I) and is why WPILib ships `SimpleMotorFeedforward` and `ArmFeedforward` helper classes.

### Segment 2.3: Live demo: tuning a velocity loop in simulation ([DEMO], 20 min)
- Mentor lives-code adding closed-loop velocity control to the provided drivetrain/shooter-style subsystem from Lesson 1, in the WPILib sim GUI (no hardware needed).
- Demo both vendor APIs side by side on two simulated motors, so students see they are conceptually identical:
  - REV: configure a `ClosedLoopController` / PID slot via `SparkMaxConfig`, then command with `closedLoopController.setReference(targetRPM, ControlType.kVelocity)`.
  - CTRE: configure `Slot0Configs` (kP/kI/kD/kV/kS) via `TalonFXConfigurator`, then command with `VelocityVoltage` control request.
- Demo live-tuning: start at kP=0 (motor does nothing but percent-output-equivalent), raise kP live using the Sim GUI or `SmartDashboard`-bound number, and show the mechanism's velocity graph oscillate, then settle, then show what an unbounded I term does (intentionally break it once, to make the failure visceral, then fix it).
- Misconception to preempt: "if it's not moving at all, my gains are wrong." First check units — a common bug is commanding "500" expecting RPM but the API expects rotations-per-second or native sensor ticks/100ms, producing an apparently-dead or wildly-fast motor. Emphasize reading the units documented for each control request type.

### Segment 2.4: Hands-on: tune your own velocity loop ([HANDS-ON], 25 min)
- Starter scaffold needed: the Lesson 1-descended project, with the stub subsystem's motor controller already constructed (REV or CTRE, mentor's choice per team's actual hardware vendor) but only exposing open-loop `setOutput(percent)`. A simulated model of the motor (`DCMotorSim` or vendor sim helper) must already be wired into simulation so students see a real velocity number change, not a static one.
- Task:
  1. Add a `setVelocity(double rps)` method to the subsystem using the vendor's velocity closed-loop API.
  2. Expose live-tunable kP/kI/kD via `SmartDashboard.putNumber`/`getNumber` (or `Preferences`) so gains can be changed without recompiling/redeploying.
  3. Bind a controller button (from Lesson 1's input binding pattern) to a command that calls `setVelocity()` with a fixed target (e.g. 3000 RPM equivalent).
  4. Tune kP (then optionally kD) live against the Sim GUI's graph of measured velocity, until the mechanism reaches the target within roughly 0.5s and holds it without visible oscillation.
- Success criteria: commanded velocity is reached and held within a self-chosen tolerance (e.g. ±5%) within 1 second, verified by watching the simulated velocity value/graph; student can explain, out loud or in a comment, what happened when they set kP too high (oscillation) and why.

### Segment 2.5: Break ([BREAK/CHECKPOINT], 10 min)
- Mentor circulates to spot-check that each student's velocity loop is actually oscillating-then-settling (not just "static and technically at target" from having left kP at 0, a common false-success students should self-check against).

### Segment 2.6: Position control + the overshoot problem ([LECTURE], 15 min)
- Contrast: position control has a subtlety velocity control doesn't — approaching a target position too fast means you *must* decelerate in time or you overshoot and the PID loop has to fight its way back, which looks (and can be) violent on a real mechanism.
- Introduce **gravity/static feedforward** concretely for an arm: "if kI is doing all the work of holding an arm up against gravity, and you disable your robot, the accumulated integral resets to zero — the arm falls, hard, from wherever it was. That's why relying purely on I to fight a constant load is dangerous; a `kG` (gravity feedforward) term computed from `cos(angle)` holds the arm up before any error-based term does anything."
- Misconception to preempt: "position PID alone is enough for any mechanism I want to move to a setpoint." Pure position PID either overshoots (high P) or is slow (low P) because it has no concept of "how fast should I be going right now given how far I have left" — it only reacts to current error. This motivates Motion Magic in the very next segment as the fix, not just an alternative.

### Segment 2.7: Motion Magic — motion profiling without the math ([LECTURE], 20 min)
- Define a **trapezoidal motion profile** conceptually first, no calculus: accelerate up to a cruise velocity, hold cruise velocity, decelerate to arrive at the target exactly at zero velocity — a velocity-vs-time graph shaped like a trapezoid. Draw/describe the shape explicitly.
- Explain Motion Magic's value proposition precisely: instead of the mechanism "racing" to the target as fast as raw position PID allows (and needing PID alone to manage deceleration, which is what causes overshoot/harsh stops), the motor controller generates a smooth, bounded profile and the PID loop just has to track *a nearby moving setpoint* the whole way, which is an easier control problem.
- Cover the three tunable Motion Magic parameters: cruise velocity (max speed during the move), acceleration (how fast it ramps up/down), jerk (optional; smooths the acceleration ramp itself to reduce mechanical shock — analogize to "the difference between a car that slams into full acceleration vs. one that eases into it").
- Analogy: an elevator in a building doesn't instantly jump to full speed and slam to a stop at your floor — it ramps up, cruises, ramps down. That smooth motion is what Motion Magic gives a robot arm/elevator "for free," calculated by the motor controller.
- Misconception to preempt: "Motion Magic replaces PID." It doesn't — Motion Magic still uses the same underlying position (and often velocity) PID/feedforward gains internally; it just changes *what setpoint* is fed to that PID loop moment-to-moment (a moving profile point rather than the final target immediately). Tuning Motion Magic's PID slot is the same skill from segment 2.2/2.3, applied to tracking a profile instead of a fixed number.
- Briefly note WPILib's own `TrapezoidProfile`/`ProfiledPIDController` as the vendor-neutral equivalent for mechanisms not using CTRE hardware, so students on REV-only teams know the same concept applies to them (REV's MAXMotion is the direct analog on SPARK MAX/Flex).

### Segment 2.8: Live demo: Motion Magic on a simulated arm ([DEMO], 15 min)
- Mentor live-configures Motion Magic (`MotionMagicConfigs`: cruise velocity, acceleration, jerk) on a simulated CTRE TalonFX arm, commands it with `MotionMagicVoltage`, and shows the resulting position/velocity graphs in the Sim GUI forming the trapezoid shape discussed in 2.7.
- Then demo the REV MAXMotion equivalent briefly on the same simulated arm concept, so students see the two vendor APIs solve the identical problem with parallel configuration objects/method names.
- Deliberately show a mis-tuned profile (cruise velocity set unrealistically high for the simulated mechanism) producing an overshoot despite Motion Magic, to reinforce that profiling reduces but doesn't eliminate the need for reasonable gains and reasonable physical limits.

### Segment 2.9: Hands-on: implement Motion Magic position control ([HANDS-ON], 30 min)
- Starter scaffold needed: same subsystem as 2.4, now also exposing a simulated position sensor value (arm angle or elevator height) in the sim model, plus the velocity-loop code students just wrote in 2.4.
- Task:
  1. Add a `setPosition(double targetRotations)` method using Motion Magic (CTRE `MotionMagicVoltage` request) or MAXMotion (REV) depending on vendor.
  2. Configure cruise velocity, acceleration, and (optionally) jerk as tunable dashboard numbers.
  3. Add a gravity feedforward term (`ArmFeedforward` or vendor-native `kG`) if modeling an arm; skip if modeling a linear mechanism.
  4. Bind two controller buttons to two different target positions (e.g., "stow" and "score") and verify smooth, non-oscillating transitions between them in simulation.
- Success criteria: the mechanism visibly ramps up, cruises, and decelerates into each target position (observable in the Sim GUI graph) without overshoot beyond a small self-chosen tolerance, and returns smoothly to the other position on the second button press.

### Segment 2.10: Checkpoint: compare REV vs CTRE side-by-side ([BREAK/CHECKPOINT], 10 min)
- Not a break — a structured comparison discussion/checkpoint. Mentor puts the REV and CTRE closed-loop configuration code for the same mechanism side by side and asks students to identify the corresponding calls/config fields in each (verifies conceptual understanding transfers across vendor APIs, which matters because many teams mix vendors across mechanisms).
- Quick informal poll/show-of-hands: "who got oscillation on their first velocity attempt," "who saw an overshoot before adding Motion Magic" — normalizes that these failure modes are expected steps in tuning, not signs of doing it wrong.

### Segment 2.11: Wrap-up + preview of Lesson 3 ([LECTURE], 5 min)
- Recap the throughline: open-loop (Lesson 1) → closed-loop velocity/position control, with and without motion profiling (Lesson 2, today).
- Forward-connection to Lesson 3: today's subsystem code called the motor controller directly inside the subsystem class. Lesson 3 introduces an abstraction layer (an IO interface) between the subsystem's control logic and the actual hardware/sim calls, so the exact closed-loop code written today can run identically against real hardware, a simulated motor, or replayed log data — this is what makes today's simulation-only workflow scale to a full competitive codebase.
- Forward-connection to Lesson 4 (stated briefly, not taught today): autonomous path following commands a drivetrain's velocity/position setpoint every loop from a trajectory sampler instead of a fixed dashboard number — the exact PID/feedforward machinery from today is what actually executes an autonomous path.

## Reference Links

- WPILib — PID Control in WPILib: https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/pidcontroller.html — vendor-neutral PID intuition and the `PIDController` class; use for the segment 2.2 lecture foundation.
- WPILib — Combining Motion Profiling and PID Control with ProfiledPIDController: https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/profiled-pidcontroller.html — the vendor-neutral equivalent of Motion Magic/MAXMotion for teams not on CTRE/REV smart controllers; reference in segment 2.7.
- WPILib — Trapezoidal Motion Profiles in WPILib: https://docs.wpilib.org/en/stable/docs/software/advanced-controls/controllers/trapezoidal-profiles.html — the underlying trapezoid math, for mentors who want the derivation; optional deeper reading.
- WPILib — Motion Profiling in Command-Based / Combining Motion Profiling and PID in Command-Based: https://docs.wpilib.org/en/stable/docs/software/commandbased/profile-subsystems-commands.html and https://docs.wpilib.org/en/stable/docs/software/commandbased/profilepid-subsystems-commands.html — how to wire profiled control into subsystem/command classes, directly relevant to segment 2.9's exercise.
- CTRE Phoenix 6 — Closed-Loop Requests (TalonFX): https://v6.docs.ctr-electronics.com/en/2024-alpha/docs/api-reference/device-specific/talonfx/closed-loop-requests.html — `PositionVoltage`/`VelocityVoltage` control requests and `Slot0Configs`, used in segments 2.3 and 2.9.
- CTRE Phoenix 6 — Motion Magic: https://v6.docs.ctr-electronics.com/en/2025/docs/api-reference/device-specific/talonfx/motion-magic.html — cruise velocity/acceleration/jerk configuration and `MotionMagicVoltage`, the core reference for segments 2.7-2.9.
- REV — Closed Loop Control (REVLib/SPARK): https://docs.revrobotics.com/revlib/spark/closed-loop — `ClosedLoopController` and PID slot configuration for SPARK MAX/Flex, used in segments 2.3-2.4.
- REV — Getting Started with PID Tuning: https://docs.revrobotics.com/revlib/spark/closed-loop/getting-started-with-pid-tuning — REV's own tuning walkthrough, a good companion to the segment 2.2 tuning heuristic.
- REV — MAXMotion Position Control: https://docs.revrobotics.com/revlib/spark/closed-loop/maxmotion-position-control — REV's Motion Magic equivalent, used in segment 2.8's REV comparison demo.

## Content Data Needed From Web Team

- **Diagram (Segment 2.1/2.2):** an open-loop vs. closed-loop block diagram — box-and-arrow showing "setpoint → controller → motor → mechanism" with a feedback arrow from mechanism sensor back to controller for the closed-loop version, and no such arrow for open-loop. Should visually make the "feedback" concept literal.
- **Diagram (Segment 2.2):** a simple annotated graph showing three overlaid response curves (measured value vs. time) for "P too low" (sluggish), "P too high" (oscillating), and "well-tuned P" (fast, settles) approaching a horizontal setpoint line.
- **Diagram (Segment 2.7/2.8):** a labeled trapezoidal velocity-vs-time profile graph: ramp up (labeled "acceleration"), flat top (labeled "cruise velocity"), ramp down, with the area under the curve up to the peak implicitly conveying "this is still just velocity, position is the area under this curve."
- **Code snippet (`DriveSubsystem-velocity-ctre.java`, Segment 2.3/2.4):** TalonFX `Slot0Configs` setup + `setVelocity(double rps)` method using `VelocityVoltage`.
- **Code snippet (`DriveSubsystem-velocity-rev.java`, Segment 2.3/2.4):** SPARK MAX `SparkMaxConfig` closed-loop slot setup + `setVelocity(double rpm)` method using `ClosedLoopController.setReference(..., ControlType.kVelocity)`.
- **Code snippet (`ArmSubsystem-motionmagic-ctre.java`, Segment 2.8/2.9):** `MotionMagicConfigs` (cruise velocity/acceleration/jerk) + `setPosition(double rotations)` using `MotionMagicVoltage`, including an `ArmFeedforward`-derived `kG` arbitrary feed-forward term passed into the control request.
- **Code snippet (`ArmSubsystem-maxmotion-rev.java`, Segment 2.8):** REV MAXMotion equivalent configuration, for the side-by-side comparison in segment 2.10.
- **Callout box (warning, Segment 2.2):** integral windup warning — plain-language explanation of why an unbounded I term plus a stuck mechanism causes a violent overshoot, and the fix (clamp accumulated error, or use a feedforward instead of I for constant loads like gravity).
- **Callout box (tip, Segment 2.3):** "check your units" — velocity control requests expect specific units (rotations/sec, RPM, or native sensor ticks per 100ms depending on API/version); mismatched unit assumptions is the most common "my loop does nothing" bug.
- **Callout box (misconception, Segment 2.7):** "Motion Magic replaces the need for PID tuning" — false; clarify it changes the setpoint trajectory fed into the same PID/feedforward loop.
- **Interactive widget idea (Segment 2.4/2.9):** a small in-browser PID/Motion-Magic response simulator — sliders for kP/kI/kD (and cruise velocity/acceleration for a second tab) driving a live canvas graph of a simulated first-order (or trapezoidal-profile-tracking) system's response, so students can build intuition before/after the hands-on segment without needing the full dev environment open.

## Common Pitfalls / FAQ

- **"My velocity loop does nothing when I command a setpoint."** Almost always a units mismatch (commanding in RPM when the API expects rotations-per-second, or vice versa) or forgetting to actually call the closed-loop `setReference`/control-request method instead of the old open-loop `set()` method left over from Lesson 1's code.
- **"My mechanism oscillates violently and won't settle."** kP is too high for the current units/gear ratio; cut it by half repeatedly until oscillation stops, then increase in small steps, per the tuning heuristic in segment 2.2.
- **"My arm slams down the instant I add the I term."** Classic integral windup: the accumulated error grew while the mechanism was momentarily stuck or before it started moving, producing a violent correction. Fix: prefer a gravity feedforward term over I for constant loads, and/or clamp the maximum accumulated integral if I must be used.
- **"Motion Magic still overshoots."** Cruise velocity or acceleration configured too aggressively for the simulated (or real) mechanism's actual capability — the profile is asking for motion the PID/feedforward loop underneath can't actually track. Lower cruise velocity/acceleration first before touching PID gains.
- **"REV and CTRE method names don't match what my partner's code has."** Expected — the two vendor APIs are conceptually identical (PID slot config object + a "set closed-loop reference" call) but named differently (`ClosedLoopController.setReference` vs. `VelocityVoltage`/`MotionMagicVoltage` control requests); segment 2.10's side-by-side comparison exists specifically to build fluency translating between them.
- **"My dashboard-tunable gains don't seem to update the running robot."** A common bug is reading the dashboard number once in the subsystem constructor instead of on every call to `setVelocity`/`setPosition`, or forgetting to re-apply the config object after changing a gain (CTRE configs need to be re-written to the device via the configurator, not just changed in a local variable).
