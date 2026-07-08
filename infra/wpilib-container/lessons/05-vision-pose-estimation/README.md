# Lesson 5 — Vision & Pose Estimation

Same TalonFX + AdvantageKit base. Vision fits the course's IO pattern cleanly: a camera is
just another IO with an `@AutoLog` inputs struct.

Team 6941 uses a **Limelight** as the AprilTag camera (see the `event_Shanghai` branch of the
robot repo: `LimelightHelpers.java` + a `limelight/Limelight` subsystem). Pose estimates come
from Limelight **MegaTag2** (`LimelightHelpers.getBotPoseEstimate_wpiBlue_MegaTag2(...)`), which
is why `Robot.java` toggles `setMegaTag2(...)` between disabled/enabled and auto.

**Exercise:** add a `limelight/` subsystem in the `roller/` mold — a `LimelightIO` with an
`@AutoLog` `LimelightIOInputs` (has-target, tag count, estimated `Pose2d`, timestamp, latency),
a `LimelightIOReal` reading the Limelight NetworkTables via `LimelightHelpers`, and a
`LimelightIOSim` returning a synthetic pose. Feed accepted MegaTag2 estimates into your
drivetrain's `SwerveDrivePoseEstimator` / `DifferentialDrivePoseEstimator` with a suitable
measurement standard deviation, rejecting estimates when no tag is visible.

> Note: `LimelightHelpers` is a single vendored file (drop-in, no vendordep) — copy the current
> one from the team repo. The Limelight itself is external hardware, so in this headless
> container the `LimelightIOSim` path is what you exercise. See
> `infra/wpilib-container/README.md` for what is and isn't pre-baked.
