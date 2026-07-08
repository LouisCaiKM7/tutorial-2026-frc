# Lesson 5 — Vision & Pose Estimation

Same TalonFX + AdvantageKit base. Vision fits the course's IO pattern cleanly: a camera is
just another IO with an `@AutoLog` inputs struct.

**Exercise:** add a `vision/` subsystem in the `roller/` mold — `VisionIO` with an `@AutoLog`
`VisionIOInputs` (has-target, tag id, estimated `Pose2d` fields), a `VisionIOSim` (or a real
`VisionIOPhoton`), and a `VisionSubsystem` that logs inputs each `periodic()`. Feed accepted
pose estimates into a `DifferentialDrivePoseEstimator` / `SwerveDrivePoseEstimator`.

> Note: team 6941's real robot uses PhotonVision + an AprilTag field layout (third-party
> vendordeps). This template ships the IO scaffolding so the pattern is identical; wiring a real
> PhotonVision `VisionIO` is the stretch goal — see `infra/wpilib-container/README.md`.
