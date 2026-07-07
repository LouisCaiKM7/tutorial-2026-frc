# Lesson 5: Vision-Based Targeting with Limelight and Pose Estimation / Sensor Fusion

## Overview

This is the capstone lesson of the course. Students take the IO-abstracted, simulation-ready drivetrain and working pose estimator they built in Lesson 4 (the PathPlannerLib project) and add a camera to it. A Limelight running an AprilTag/fiducial pipeline becomes a new `VisionIO` implementation — structurally no different from the drivetrain's `GyroIO` or motor IOs from Lesson 3 — that reports a candidate robot pose plus a timestamp. Students read that data with `LimelightHelpers`, first as raw `tx`/`ty`/`ta` targeting numbers for a closed-loop "aim at target" command driven by the PID skills from Lesson 2, and then as a full field-relative pose (MegaTag/MegaTag2) that gets fused into the `SwerveDrivePoseEstimator`/`DifferentialDrivePoseEstimator` already running from Lesson 4. The lesson closes by comparing Limelight to PhotonVision so students understand this is a category of tool, not a single vendor's product. By the end, students see the full loop a modern competitive robot runs: a camera (IO-abstracted sensor) reports where a tag is, that becomes "where am I" (pose estimation), which becomes "how do I get there" (closed-loop control) — the same three ideas from Lessons 3, 4, and 2 recombined into one system.

**Learning objectives** — student can:
- Configure a Limelight AprilTag/fiducial pipeline via the web UI (pipeline type, tag family, tag size, exposure) and verify it is detecting tags.
- Read `tx`, `ty`, `ta` and MegaTag/MegaTag2 pose data from a Limelight using `LimelightHelpers` in Java.
- Write a `VisionIO` interface (real Limelight implementation + a simulation/stub implementation) that fits the Lesson 3 IO pattern.
- Implement a closed-loop "aim at target" command that drives drivetrain heading correction with a PID controller on `tx`, including a minimum-command term to defeat static friction deadband.
- Explain the difference between MegaTag1 and MegaTag2, including why MegaTag2 requires a known robot heading (`SetRobotOrientation`) and why teams usually trust MegaTag2 heading less than gyro heading.
- Fuse a vision pose estimate into an existing `SwerveDrivePoseEstimator`/`DifferentialDrivePoseEstimator` via `addVisionMeasurement`, correctly using the estimate's own timestamp for latency compensation and setting appropriate standard deviations.
- Describe at least two concrete criteria (cost, ecosystem, hardware/compute model) a team would use to choose between Limelight and PhotonVision.

**Prerequisites from prior lessons:**
- Lesson 1 §Command-Based Structure (subsystems/commands, `RobotContainer` wiring) — the aim command is built the same way as any other command.
- Lesson 2 §PID Tuning (proportional/PID control, deadband/minimum-command trick) — reused directly for the "aim at tx" controller.
- Lesson 3 §IO Abstraction Pattern (interface + real/sim/replay implementation split, logging inputs through an `Inputs` object) — the `VisionIO` interface follows this exact shape.
- Lesson 4 §Pose Estimation/Odometry (the drivetrain's `SwerveDrivePoseEstimator`/`DifferentialDrivePoseEstimator` already running, being fed wheel/gyro odometry every loop) — this lesson adds a second measurement source into that same estimator.

## Session Agenda (Timed)

Total session length: **165 minutes**.

| # | Segment | Type | Time |
|---|---|---|---|
| 5.1 | Why vision, and where it fits in the stack | [LECTURE] | [0:00–0:15] (15 min) |
| 5.2 | Limelight pipeline setup (AprilTag/fiducial) | [DEMO] | [0:15–0:30] (15 min) |
| 5.3 | Pipeline setup hands-on | [HANDS-ON] | [0:30–0:50] (20 min) |
| 5.4 | Break | [BREAK/CHECKPOINT] | [0:50–1:00] (10 min) |
| 5.5 | Reading targeting data: `LimelightHelpers`, tx/ty/ta, and a `VisionIO` interface | [LECTURE] | [1:00–1:20] (20 min) |
| 5.6 | Build `VisionIO` + closed-loop aim command | [HANDS-ON] | [1:20–1:45] (25 min) |
| 5.7 | MegaTag/MegaTag2 pose estimation concepts | [LECTURE] | [1:45–2:00] (15 min) |
| 5.8 | Break | [BREAK/CHECKPOINT] | [2:00–2:05] (5 min) |
| 5.9 | Fusing vision pose into the pose estimator | [DEMO] | [2:05–2:20] (15 min) |
| 5.10 | Fusion hands-on + validation | [HANDS-ON] | [2:20–2:35] (15 min) |
| 5.11 | PhotonVision vs. Limelight, wrap-up, capstone recap | [LECTURE] | [2:35–2:45] (10 min) |

Sum check: 15+15+20+10+20+25+15+5+15+15+10 = 165 minutes. ✓

## Segment Details

### Segment 5.1: Why vision, and where it fits in the stack ([LECTURE], 15 min)

- **Talking points:**
  - Recap the course arc explicitly: Lesson 1 gave you the skeleton, Lesson 2 gave you precise closed-loop actuation, Lesson 3 gave you an architecture where hardware is swappable behind interfaces, Lesson 4 used all of that to drive a pre-planned path autonomously. Today's question: how does the robot *actually* know where it is on the field, and how does it aim precisely at something without a human driver's eyes?
  - Wheel + gyro odometry (Lesson 4) drifts over a match — small errors in wheel diameter, scrub during defense, gyro drift, all accumulate. A camera that can see fixed, known field landmarks (AprilTags) gives an absolute position fix that doesn't drift, at the cost of being noisier and only available when tags are visible.
  - Frame the camera architecturally as "just another sensor behind an IO interface" — exactly like the gyro or the encoder was in Lesson 3. It reports some inputs (tag visibility, tx/ty/ta, or a candidate pose + timestamp) every loop, and the rest of the robot code doesn't care whether that came from a real Limelight, a PhotonVision camera, or a sim stub.
  - Two distinct use cases that are easy to conflate: (1) **targeting** — "turn/drive so a specific thing is centered in view," a closed-loop control problem solved with PID on tx, no field coordinates needed; (2) **localization** — "where am I on the field," which needs the camera to see a tag with a *known field position* and produces a pose estimate that gets fused with odometry.
  - Analogy: think of tx/ty/ta as a hunter's rifle scope reticle — it only tells you "target is X degrees left of center," nothing about the map. MegaTag pose estimation is more like GPS — it tells you "you're standing at this X, Y on the map," and you can throw that GPS fix away and take just the compass (heading) if you trust your compass more.
  - Common misconception to preempt: "the pose estimator's addVisionMeasurement replaces odometry." It does not — it's a Kalman-filter-style *correction* applied on top of continuous odometry; the estimator still needs wheel/gyro updates every loop, vision just nudges it back toward truth periodically.

### Segment 5.2: Limelight pipeline setup (AprilTag/fiducial) ([DEMO], 15 min)

- **Talking points / demo script:**
  - Show the Limelight web UI at `http://limelight.local:5801` (or `http://10.TE.AM.11:5801` on the FRC team network). Walk through the tabs: Input, Standard/Fiducial settings, Output.
  - In the **Input** tab: set Pipeline Type to "Fiducial Markers"; discuss resolution trade-off — higher resolution gives better 3D pose accuracy at range but costs framerate; 640x480 is common for pure 2D/close-range tracking.
  - In the fiducial-specific settings: set tag family to "AprilTag Classic 36h11" (the FRC standard) and set the tag size (165.1 mm for current-era FRC tags — mention this changes with field/game year, always check the current game manual).
  - Demo tuning knobs: reduce exposure to fight motion blur while driving (stop reducing once tags start dropping out); increase "Detector Downscale" to trade accuracy for framerate; use the ID filter or raise "Quality Threshold" if spurious/incorrect tag IDs show up.
  - Show the live camera stream with tag outlines/IDs overlaid confirming detection, and show the `Output` tab's raw JSON / NetworkTables values updating live as you move the camera.
  - Analogy: tuning a pipeline is like focusing a camera lens and picking ISO — you're trading noise/blur against how much light/detail you actually need for the job.
  - Common misconception to preempt: "one pipeline configuration works for every distance/lighting condition." Competition lighting varies by venue; teams often keep 2-3 saved pipelines (e.g., different exposure) and switch via `LimelightHelpers.setPipelineIndex()`.

### Segment 5.3: Pipeline setup hands-on ([HANDS-ON], 20 min)

- **Starter scaffold:** each student station has a physical Limelight (or a shared set of Limelights on tripods pointed at a printed AprilTag) connected to a laptop/robot radio network, plus the Lesson 4 project checked out.
- **Task:**
  1. Connect to your Limelight's web UI and confirm it appears on the network.
  2. Create/select a pipeline, set it to Fiducial Markers, 36h11, correct tag size.
  3. Point the camera at a printed AprilTag and confirm the UI shows a green detection box with the correct tag ID.
  4. Tune exposure so the tag is detected reliably at a distance of ~3-4 meters and from an angle (not just head-on).
  5. Note your pipeline index (0-9) — you'll reference it in code next segment.
- **Success criteria:** the web UI's Output tab shows a non-zero `tv` (valid target) with a stable `tx`/`ty`/`ta` while the tag is in frame, and detection does not flicker on/off when the camera is held reasonably steady.

### Segment 5.4: Break ([BREAK/CHECKPOINT], 10 min)

- Checkpoint: every station should have a detecting pipeline before moving on. Mentors circulate to fix exposure/tag-size/network issues now — this blocks everything after it.

### Segment 5.5: Reading targeting data — `LimelightHelpers`, tx/ty/ta, and a `VisionIO` interface ([LECTURE], 20 min)

- **Talking points:**
  - Introduce `LimelightHelpers.java` — a single-file helper class Limelight publishes (dropped into `frc.robot`), used as static method calls, no instantiation needed, one Limelight per NetworkTables name string (default `"limelight"`).
  - Show the basic reads: `LimelightHelpers.getTX(name)`, `getTY(name)`, `getTA(name)`, and `getTV(name)` (is a valid target visible at all). Emphasize: these are in the *camera's* frame, degrees off-center, not field coordinates.
  - Show the pose-based reads used for localization: `LimelightHelpers.getBotPoseEstimate_wpiBlue(name)` (MegaTag1) and `getBotPoseEstimate_wpiBlue_MegaTag2(name)` (MegaTag2) — both return a `PoseEstimate` object bundling a `Pose2d`, a timestamp, and tag-count/ambiguity info, specifically designed to be handed straight to `addVisionMeasurement`.
  - Now connect to Lesson 3's IO pattern: define a `VisionIO` interface with an `updateInputs(VisionIOInputs inputs)` method and an `Inputs` class holding fields like `hasTarget`, `tx`, `ty`, `ta`, and (for later) the fused pose fields. Write `VisionIOLimelight implements VisionIO` that calls `LimelightHelpers` under the hood, and a `VisionIOSim`/no-op stub that reports "no target" for anyone without hardware in front of them — mirroring exactly the real/sim split used for the drivetrain in Lesson 3-4.
  - Analogy: `LimelightHelpers` is a thin driver, same category as a motor controller's vendor API from Lesson 2 — you don't put it directly in your subsystem/command logic, you wrap it in an IO layer so the rest of the code never imports it directly.
  - Common misconception to preempt: "I can call `getTX()` from inside my command's `execute()` every loop and it's fine." It's fine functionally, but it breaks the IO pattern's testability — route it through `VisionIO.updateInputs()` like every other sensor so sim/replay keeps working and logging captures it automatically.

### Segment 5.6: Build `VisionIO` + closed-loop aim command ([HANDS-ON], 25 min)

- **Starter scaffold:** the Lesson 4 project (IO-abstracted swerve/differential drivetrain, PathPlannerLib autos, working pose estimator) plus a provided empty `VisionIO.java` interface stub and `LimelightHelpers.java` already dropped into the project.
- **Task:**
  1. Finish the `VisionIO` interface (`VisionIOInputs` with `hasTarget`, `tx`, `ty`, `ta`) and implement `VisionIOLimelight`.
  2. Add a `Vision` subsystem that owns a `VisionIO` and exposes `getTx()`/`hasTarget()` to commands (following the same subsystem-wraps-IO shape as the drivetrain).
  3. Write an `AimAtTarget` command: a `PIDController` on `tx` (setpoint 0), output clamped and fed as the drivetrain's rotation input; add a minimum-command constant so the drivetrain doesn't stall out from static friction when the error is small.
  4. Wire the command to a joystick button (hold-to-aim) in `RobotContainer`, alongside normal teleop drive.
  5. Test at a physical station: hold the button while a tag is off-center and confirm the robot (or simulated heading readout, if no physical drivetrain is available at that station) rotates to center it.
- **Success criteria:** with the tag visibly off-center, holding the aim button drives `tx` toward 0 and the robot/sim heading stabilizes with `tx` within about ±1-2 degrees, without oscillating continuously (a sign of P being tuned too aggressively) or stalling short of centered (a sign the minimum-command term is missing or too small).

### Segment 5.7: MegaTag/MegaTag2 pose estimation concepts ([LECTURE], 15 min)

- **Talking points:**
  - Zoom out from "aim at one tag" to "use tags to know my field pose." A single AprilTag detection can, in principle, be turned into a full 3D pose of the camera relative to that tag (since the tag's field position and orientation are known from the field layout) — this is what MegaTag does.
  - MegaTag1 problem: with only one tag visible, the pose solution can be ambiguous (multiple candidate poses fit the same image, a classic "pose ambiguity" issue in single-tag PnP solves) — accuracy and robustness improve a lot with multiple simultaneous tags, but multi-tag visibility isn't always available on a real field.
  - MegaTag2 fixes this by using the robot's known heading (from the gyro) as an additional constraint — call `LimelightHelpers.SetRobotOrientation(name, yaw, ...)` every loop with your gyro yaw *before* reading the MegaTag2 pose. This removes the ambiguity and gives good single-tag estimates too, which is why it's the generally recommended default today.
  - Important asymmetry: because MegaTag2 leans on your gyro for heading, its own heading output is *not* independent information — teams typically set a very high (untrusted) standard deviation on the heading component of the vision measurement and a much lower one on x/y, so the pose estimator keeps trusting the gyro for rotation but accepts the vision fix for position.
  - Analogy: MegaTag2 is like a hiker using a known landmark plus their own compass reading to fix their map position — the compass (gyro) is assumed correct, so the landmark sighting mainly refines "where," not "which way I'm facing."
  - Common misconception to preempt: "more tags visible = always better, so don't filter anything." In practice you should still reject vision updates when tag count is 0, ambiguity is high, or the robot is spinning fast (motion blur), otherwise you feed bad data into the filter — this is `reject if 0 tags` / `reject if angular velocity too high` logic, standard in example code.

### Segment 5.8: Break ([BREAK/CHECKPOINT], 5 min)

- Short break/checkpoint before the fusion hands-on. Mentors confirm every station's `AimAtTarget` command from 5.6 is working before moving to pose fusion, since fusion code reuses the same `VisionIO` inputs.

### Segment 5.9: Fusing vision pose into the pose estimator ([DEMO], 15 min)

- **Talking points / demo script:**
  - Recall from Lesson 4: the drivetrain already runs a `SwerveDrivePoseEstimator`/`DifferentialDrivePoseEstimator`, updated every loop with `updateWithTime(timestamp, gyroAngle, wheelPositions/speeds)`.
  - Show adding a vision correction: each loop (or whenever a new estimate is available), call `poseEstimator.addVisionMeasurement(visionPose, timestampSeconds, visionStdDevs)`. Emphasize: `timestampSeconds` must be the *capture* timestamp reported by the camera (accounting for pipeline latency), not `Timer.getFPGATimestamp()` at the moment you read it in code — `LimelightHelpers`' `PoseEstimate` already returns this adjusted timestamp for you.
  - Demo constructing `visionStdDevs` as a `Matrix<N3, N1>` (or `VecBuilder.fill(x, y, theta)`): smaller values mean "trust this measurement more." Show a simple heuristic: scale up std devs (trust vision less) as tag distance increases or when only one tag is visible; use very high theta std dev with MegaTag2 for the reasons discussed in 5.7.
  - Show the full guard pattern: only call `addVisionMeasurement` when `hasTarget` is true, tag count > 0, and (optionally) estimated pose is on the field / not a wild outlier — never feed a zero/garbage pose into the filter.
  - Analogy: `addVisionMeasurement` is like periodically correcting a ship's dead-reckoning position with a star sighting — you don't throw away the compass-and-speed estimate between sightings, you nudge it when a good sighting comes in.
  - Common misconception to preempt: "I should call `resetPosition()` with the vision pose instead." `resetPosition` throws away all prior odometry history and hard-sets the pose — appropriate only at match start / known field reset points, not as the steady-state fusion mechanism; `addVisionMeasurement` is what should run continuously.

### Segment 5.10: Fusion hands-on + validation ([HANDS-ON], 15 min)

- **Starter scaffold:** same project as 5.6, now with the `AimAtTarget` command working; drivetrain's pose estimator from Lesson 4 already logging pose to SmartDashboard/Elastic/AdvantageScope.
- **Task:**
  1. Extend `VisionIOInputs` to include the MegaTag2 pose estimate fields (`Pose2d`, timestamp, tag count).
  2. In `VisionIOLimelight.updateInputs()`, call `LimelightHelpers.SetRobotOrientation` with the drivetrain's current gyro yaw, then read `getBotPoseEstimate_wpiBlue_MegaTag2`.
  3. In the drivetrain subsystem's periodic loop, guard-check the vision inputs and call `addVisionMeasurement` with an appropriate std-dev vector when a valid estimate exists.
  4. Validate: manually drive (or nudge, on a tripod-mounted test) the robot/camera away from its last known pose, bring a tag into view, and confirm the pose estimator's reported position visibly snaps/corrects toward the tag's known field location on the dashboard/AdvantageScope field view rather than continuing to drift.
  5. Stretch goal: try deliberately setting the std devs very low (over-trusting vision) and observe jittery/noisy pose jumps, then raise them back — reinforcing what the parameter physically does.
- **Success criteria:** with a tag visible, the displayed estimated pose converges toward the tag's known field position within a couple of seconds and stays stable (no jumping) when the tag is lost from view; deliberately-bad std devs (too low) visibly cause pose jitter, confirming students understand the tuning knob.

### Segment 5.11: PhotonVision vs. Limelight, wrap-up, capstone recap ([LECTURE], 10 min)

- **Talking points:**
  - PhotonVision is the major open-source alternative: free software you run on your own coprocessor (e.g., Raspberry Pi, Orange Pi) with a supported USB/CSI camera, versus Limelight's turnkey packaged camera + compute + software product you buy as one unit.
  - Rough decision framing for a team: Limelight trades money for setup time and support polish (flash it, point it, configure via web UI, done) — good for teams with less mentor bandwidth for embedded Linux/camera calibration work. PhotonVision trades setup/maintenance effort for lower cost and more hardware flexibility (choose your own camera/coprocessor, tune more knobs) — good for teams with more software mentor capacity or tighter budgets, or who want multiple cameras per coprocessor.
  - Reassure students the *concepts* transfer directly: PhotonVision also has a pipeline-based web UI for AprilTag pipelines, its own helper API (`PhotonCamera`/`PhotonTrackedTarget`/`PhotonPoseEstimator`) that plays the same tx/ty/pose role as `LimelightHelpers`, and its own `PhotonPoseEstimator` designed to feed `addVisionMeasurement` the same way. The IO-abstraction skill from this lesson (a `VisionIO` interface) is exactly what would let a team swap vendors later without touching command/subsystem logic.
  - Common misconception to preempt: "PhotonVision and Limelight produce fundamentally different data you'd program totally differently." At the WPILib integration boundary, both ultimately hand you "a candidate `Pose2d` plus a timestamp" (or tx/ty numbers) — the vendor-specific code is entirely contained in the `VisionIO` implementation, which is the whole point of having designed it that way.
  - Capstone recap: walk the full chain built across the course — Lesson 1's command-based skeleton runs Lesson 2's PID-controlled subsystems, which Lesson 3 made swappable/simulatable via the IO pattern, which Lesson 4 drove autonomously along planned paths using pose estimation, which Lesson 5 just made *more accurate* by fusing in vision — and closed the "aim precisely at something" loop using the exact same PID skill from Lesson 2. This is what a real competitive robot codebase looks like.

## Reference Links

- [Pipeline Setup](https://docs.limelightvision.io/docs/docs-limelight/getting-started/pipelines) — walkthrough of pipeline types and settings; primary reference for Segment 5.2/5.3.
- [Limelight Zero-Code Robotic Perception (Getting Started Summary)](https://docs.limelightvision.io/docs/docs-limelight/getting-started/summary) — orientation for first-time setup/networking, useful before 5.2.
- [Tracking AprilTags](https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltags) — tag family/size settings and fiducial-specific tuning knobs referenced in 5.2/5.3.
- [FRC Programming with LimelightLib (WPILib Java & C++)](https://docs.limelightvision.io/docs/docs-limelight/apis/limelight-lib) — install/usage instructions for `LimelightHelpers.java`, used throughout 5.5-5.10.
- [LimelightHelpers Java Reference](https://limelightlib-wpijava-reference.limelightvision.io/frc/robot/LimelightHelpers.html) — full method-by-method javadoc-style reference; hand this to students during 5.5/5.6 for exact method signatures.
- [NetworkTables API](https://docs.limelightvision.io/docs/docs-limelight/apis/complete-networktables-api) — authoritative definitions of tx/ty/ta/tv and other raw NT keys, used in 5.5.
- [Aiming With Visual Servoing](https://docs.limelightvision.io/docs/docs-limelight/tutorials/tutorial-aiming-with-visual-servoing) — the canonical PID-on-tx aiming tutorial and minimum-command trick behind Segment 5.6.
- [Robot Localization with MegaTag](https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltag-robot-localization) — MegaTag1 concepts and ambiguity discussion for Segment 5.7.
- [Robot Localization with MegaTag2](https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltag-robot-localization-megatag2) — MegaTag2 concepts, `SetRobotOrientation` usage, and std-dev guidance for Segments 5.7/5.9/5.10.
- [Localization with MegaTag (swerve pose estimation tutorial)](https://docs.limelightvision.io/docs/docs-limelight/tutorials/tutorial-swerve-pose-estimation) — worked example fusing MegaTag/MegaTag2 into a swerve pose estimator, direct basis for Segments 5.9/5.10.
- [Pose Estimators — WPILib Docs](https://docs.wpilib.org/en/stable/docs/software/advanced-controls/state-space/state-space-pose-estimators.html) — conceptual explanation of `*DrivePoseEstimator` classes, latency compensation, and std devs; core reference for 5.9/5.10.
- [SwerveDrivePoseEstimator (WPILib Java API)](https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/math/estimator/SwerveDrivePoseEstimator.html) — exact method signatures for `addVisionMeasurement`/`updateWithTime` for swerve-based projects.
- [DifferentialDrivePoseEstimator (WPILib Java API)](https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/math/estimator/DifferentialDrivePoseEstimator.html) — same, for differential-drive-based projects.
- [PhotonVision Docs — About PhotonVision](https://docs.photonvision.org/en/latest/docs/description.html) — background on the open-source alternative for Segment 5.11.
- [PhotonVision Docs — Using WPILib Pose Estimation, Simulation, and PhotonVision Together](https://docs.photonvision.org/en/latest/docs/examples/poseest.html) — shows the PhotonVision-side equivalent of the fusion workflow taught in this lesson, useful if a mentor wants a side-by-side comparison for 5.11.

## Content Data Needed From Web Team

- **Segment 5.1:** Diagram — a "stack" diagram showing the five-lesson build-up as layers (Lesson 1 command-based skeleton at the bottom, then Lesson 2 closed-loop control, then Lesson 3 IO abstraction, then Lesson 4 autonomous/pose estimation, then Lesson 5 vision at the top), with arrows showing "vision" feeding into both the "closed-loop control" layer (targeting) and the "pose estimation" layer (localization). Tip callout: "Two different jobs: aiming (tx/ty, no field coordinates) vs. localizing (fused Pose2d)."
- **Segment 5.2:** Diagram — annotated screenshot-style mockup of the Limelight web UI Input tab showing Pipeline Type dropdown, resolution setting, and the fiducial family/tag-size fields, with callouts pointing at each. Tip callout: "Save multiple pipelines for different lighting/exposure conditions and hot-swap with `setPipelineIndex()`."
- **Segment 5.3:** Success-criteria checklist widget (interactive checkbox list): "web UI reachable," "pipeline type = Fiducial Markers," "tag family = 36h11," "tag size set correctly," "tv=1 with stable tx/ty at 3-4m and off-angle."
- **Segment 5.5:** Code snippet, Java, `VisionIO.java` — interface with `VisionIOInputs` (fields: `boolean hasTarget`, `double tx`, `double ty`, `double ta`) and a single `updateInputs(VisionIOInputs inputs)` method, mirroring the Lesson 3 IO interface shape.
  Code snippet, Java, `VisionIOLimelight.java` — implementation of `VisionIO` calling `LimelightHelpers.getTV/getTX/getTY/getTA` inside `updateInputs`.
  Code snippet, Java, `VisionIOSim.java` (or `VisionIOStub.java`) — no-op implementation reporting `hasTarget = false`, for students without hardware.
  Warning callout: "Don't call `LimelightHelpers` methods directly inside command `execute()` — route through `VisionIO.updateInputs()` so sim/replay/logging keep working."
- **Segment 5.6:** Code snippet, Java, `Vision.java` subsystem — wraps a `VisionIO`, calls `updateInputs` in `periodic()`, exposes `hasTarget()`/`getTx()`.
  Code snippet, Java, `AimAtTarget.java` command — constructs a `PIDController`, computes rotation output from `-controller.calculate(vision.getTx(), 0)`, adds a minimum-command constant, feeds output to the drivetrain's rotation input, `isFinished()` false (hold-to-run) or true when within tolerance depending on desired UX.
  Diagram — simple block diagram: Limelight → tx → PID controller → drivetrain rotation command, with the "minimum command" branch shown as an additive term near zero error.
  Misconception callout: "If the robot oscillates around the target, your P gain is probably too high — cut it, don't add D first."
- **Segment 5.7:** Diagram — two side-by-side panels: (left) MegaTag1 single-tag pose ambiguity, showing two plausible camera poses fitting one tag image; (right) MegaTag2 with a gyro-heading arrow constraining the solution to one pose. Tip callout: "Call `SetRobotOrientation()` with fresh gyro yaw every loop before reading MegaTag2 — stale heading data degrades the fix."
  Misconception callout: "More visible tags isn't automatically used correctly — you still must reject 0-tag or high-ambiguity/high-angular-velocity updates in your own guard code."
- **Segment 5.9:** Code snippet, Java, drivetrain subsystem `periodic()` excerpt — showing `addVisionMeasurement(visionInputs.pose, visionInputs.timestamp, VecBuilder.fill(xStdDev, yStdDev, thetaStdDev))` guarded by `if (visionInputs.hasTarget && visionInputs.tagCount > 0)`.
  Diagram — timeline diagram showing "capture timestamp" vs "read timestamp" vs "now," illustrating why the pose estimator needs the camera's own timestamp for latency compensation (rollback-then-replay behavior).
  Warning callout: "Never feed a zero/garbage `Pose2d` into `addVisionMeasurement` — always guard on `hasTarget`/tag count first."
- **Segment 5.10:** Interactive widget idea — a small slider demo (can be a static before/after pair of screenshots if a live widget isn't feasible) showing pose-estimator behavior at low vs. high vision std devs: low std dev shows a jittery/jumpy simulated pose trace, high std dev shows a smooth, slow-to-correct trace.
  Code snippet, Java, `VisionIOInputs` extended fields — `Pose2d estimatedPose`, `double timestampSeconds`, `int tagCount`, for the MegaTag2-based fields added in this segment.
- **Segment 5.11:** Diagram/table — simple two-column comparison table: Limelight (packaged hardware+software, higher cost, less setup/maintenance) vs. PhotonVision (open source, run on your own coprocessor, lower cost, more configuration/maintenance effort), row-labeled by cost / setup effort / hardware flexibility / community-support model.
  Capstone diagram — recap graphic reusing the Segment 5.1 stack diagram, now with all five lessons "lit up" to visually close the course arc.

## Common Pitfalls / FAQ

- **Limelight web UI unreachable from a laptop.** Usually a networking/mDNS issue — try the numeric team IP (`10.TE.AM.11:5801`) instead of `limelight.local:5801`, and confirm the laptop is on the same network/radio as the Limelight.
- **Tag detected inconsistently / flickers on and off.** Almost always exposure or motion blur — lower exposure first; if that doesn't help, check the tag isn't glossy/reflective or physically damaged/warped, and confirm tag size in the pipeline matches the physically printed tag.
- **`tx`/`ty` seem to jump to 0 or stale values when no tag visible.** Always gate on `getTV()`/`hasTarget` before trusting `tx`/`ty` — a value of 0 with `tv=0` means "no target," not "target is centered."
- **Aim command oscillates and never settles.** P gain too high for the achievable loop rate/mechanical response — reduce P before adding D; also confirm the minimum-command constant isn't itself larger than needed (an oversized minimum command causes overshoot past zero error).
- **Aim command stalls a few degrees off center and never fully corrects.** Classic static-friction deadband — the PID output near zero error is smaller than what the drivetrain needs to actually move; add/increase the minimum-command term.
- **Pose estimator "teleports" or jitters wildly after adding vision.** Vision standard deviations set too low (over-trusting a single, possibly noisy/single-tag estimate) — raise std devs, and confirm you are gating on tag count/ambiguity before calling `addVisionMeasurement` at all.
- **Pose estimator never corrects, keeps drifting.** Standard deviations set too high (effectively ignoring vision), or `addVisionMeasurement` is never actually being called — log a counter of vision updates applied to check it's firing, and check the `hasTarget`/tag-count guard isn't permanently false due to a pipeline misconfiguration from Segment 5.2/5.3.
- **Using the wrong timestamp for `addVisionMeasurement`.** Passing `Timer.getFPGATimestamp()` at the moment you read the value instead of the camera's own reported capture timestamp silently breaks latency compensation and biases the fused pose — always use the timestamp bundled with `LimelightHelpers`' pose-estimate object.
- **MegaTag2 pose looks wrong/rotated.** `SetRobotOrientation()` was never called, or is being called with stale/wrong-units gyro yaw (degrees vs. radians mismatch, or forgetting to call it every loop before reading the pose) — MegaTag2 silently degrades to a bad estimate without an explicit error if this is missed.
- **Confusing MegaTag1 and MegaTag2 API calls.** They are separate methods (`getBotPoseEstimate_wpiBlue` vs. `getBotPoseEstimate_wpiBlue_MegaTag2`) with different assumptions (MegaTag2 requires fresh robot orientation) — mixing them up (e.g., calling MegaTag2's getter without ever setting orientation) is a common copy-paste error.
