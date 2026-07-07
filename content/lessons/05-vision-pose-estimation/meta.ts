import type { LessonMeta } from "@/lib/types";

/**
 * Structural + AI-context metadata for Lesson 5 (the capstone), ported from the real,
 * reviewed source doc `docs/drafts/lessons/lesson-5.md` (§Overview, §Session Agenda,
 * §Segment Details, §Reference Links). The lecture/practice *content* lives in
 * `lecture.mdx` / `practice.mdx`.
 *
 * `sections[].aiContext.taughtConcepts` is cumulative **within this lesson's chronological
 * session order** (per ARCHITECTURE.md §5 — "concepts already taught up to that point"),
 * not file order. The real teaching order interleaves hands-on segments between lecture
 * segments (5.1, 5.2, 5.3[practice], 5.5, 5.6[practice], 5.7, 5.9, 5.10[practice], 5.11), so
 * e.g. the practice-vision-io-aim-command section (5.6) must NOT include MegaTag concepts
 * taught later in 5.7, even though both are in this same lesson.
 */
export const meta: LessonMeta = {
  id: "05-vision-pose-estimation",
  number: 5,
  title: "Vision-Based Targeting with Limelight and Pose Estimation / Sensor Fusion",
  summary:
    "The capstone: students take the IO-abstracted drivetrain and pose estimator built in " +
    "Lesson 4 and add a camera to it. A Limelight AprilTag pipeline becomes a new VisionIO " +
    "implementation - structurally no different from the Lesson 3 GyroIO/motor IOs - that " +
    "students first read as raw tx/ty/ta targeting numbers for a PID-driven aim command " +
    "(Lesson 2's skill), then as a MegaTag/MegaTag2 field pose fused into the " +
    "SwerveDrivePoseEstimator/DifferentialDrivePoseEstimator already running from Lesson 4. " +
    "Closes with Limelight vs. PhotonVision so students see this as a category of tool, not " +
    "one vendor's product, and a recap of the full five-lesson build-up.",
  objectives: [
    "Configure a Limelight AprilTag/fiducial pipeline via the web UI (pipeline type, tag family, tag size, exposure) and verify it is detecting tags.",
    "Read tx, ty, ta and MegaTag/MegaTag2 pose data from a Limelight using LimelightHelpers in Java.",
    "Write a VisionIO interface (real Limelight implementation + a simulation/stub implementation) that fits the Lesson 3 IO pattern.",
    "Implement a closed-loop 'aim at target' command that drives drivetrain heading correction with a PID controller on tx, including a minimum-command term to defeat static friction deadband.",
    "Explain the difference between MegaTag1 and MegaTag2, including why MegaTag2 requires a known robot heading (SetRobotOrientation) and why teams usually trust MegaTag2 heading less than gyro heading.",
    "Fuse a vision pose estimate into an existing SwerveDrivePoseEstimator/DifferentialDrivePoseEstimator via addVisionMeasurement, correctly using the estimate's own timestamp for latency compensation and setting appropriate standard deviations.",
    "Describe at least two concrete criteria (cost, ecosystem, hardware/compute model) a team would use to choose between Limelight and PhotonVision.",
  ],
  prerequisites: [
    "Lesson 1 - Command-Based Structure (subsystems/commands, RobotContainer wiring) - the aim command is built the same way as any other command.",
    "Lesson 2 - PID Tuning (proportional/PID control, deadband/minimum-command trick) - reused directly for the 'aim at tx' controller.",
    "Lesson 3 - IO Abstraction Pattern (interface + real/sim/replay implementation split, logging inputs through an Inputs object) - the VisionIO interface follows this exact shape.",
    "Lesson 4 - Pose Estimation/Odometry (the drivetrain's SwerveDrivePoseEstimator/DifferentialDrivePoseEstimator already running, fed wheel/gyro odometry every loop) - this lesson adds a second measurement source into that same estimator.",
  ],
  totalMinutes: 165,
  agenda: [
    { id: "5.1", label: "Why vision, and where it fits in the stack", minutes: 15, type: "lecture" },
    { id: "5.2", label: "Limelight pipeline setup (AprilTag/fiducial)", minutes: 15, type: "demo" },
    { id: "5.3", label: "Pipeline setup hands-on", minutes: 20, type: "hands-on" },
    { id: "5.4", label: "Break", minutes: 10, type: "break" },
    { id: "5.5", label: "Reading targeting data: LimelightHelpers, tx/ty/ta, and a VisionIO interface", minutes: 20, type: "lecture" },
    { id: "5.6", label: "Build VisionIO + closed-loop aim command", minutes: 25, type: "hands-on" },
    { id: "5.7", label: "MegaTag/MegaTag2 pose estimation concepts", minutes: 15, type: "lecture" },
    { id: "5.8", label: "Break", minutes: 5, type: "break" },
    { id: "5.9", label: "Fusing vision pose into the pose estimator", minutes: 15, type: "demo" },
    { id: "5.10", label: "Fusion hands-on + validation", minutes: 15, type: "hands-on" },
    { id: "5.11", label: "PhotonVision vs. Limelight, wrap-up, capstone recap", minutes: 10, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-5-pipeline-setup",
      title: "Pipeline setup hands-on",
      summary:
        "Connect to a Limelight, configure a Fiducial Markers pipeline (36h11, correct tag " +
        "size), and tune exposure until tv/tx/ty/ta are stable at 3-4m and off-angle.",
    },
    {
      id: "ex-5-vision-io-aim",
      title: "Build VisionIO + closed-loop aim command",
      summary:
        "Implement VisionIO/VisionIOLimelight, a Vision subsystem, and an AimAtTarget PID " +
        "command (with minimum-command term) wired to a hold-to-aim button.",
    },
    {
      id: "ex-5-fusion-validation",
      title: "Fusion hands-on + validation",
      summary:
        "Extend VisionIOInputs with MegaTag2 pose fields, call SetRobotOrientation before " +
        "reading the pose, and guard-call addVisionMeasurement from the drivetrain's " +
        "periodic loop; validate the pose estimator corrects toward a tag's known position.",
    },
  ],
  sections: [
    {
      id: "lecture-why-vision",
      title: "Why vision, and where it fits in the stack",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
        ],
      },
    },
    {
      id: "lecture-limelight-pipeline-setup",
      title: "Limelight pipeline setup (AprilTag/fiducial)",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
        ],
        taughtSnippetSummaries: [
          "No code this segment - Limelight web UI configuration only.",
        ],
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/getting-started/pipelines",
          "https://docs.limelightvision.io/docs/docs-limelight/getting-started/summary",
          "https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltags",
        ],
      },
    },
    {
      id: "practice-pipeline-setup",
      title: "Pipeline setup hands-on",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
        ],
        exerciseSummary:
          "Connect to a Limelight, configure a Fiducial Markers pipeline (36h11, correct tag " +
          "size), and tune exposure until tv/tx/ty/ta are stable at 3-4m and off-angle.",
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/getting-started/pipelines",
          "https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltags",
        ],
      },
    },
    {
      id: "lecture-vision-io-targeting-data",
      title: "Reading targeting data: LimelightHelpers, tx/ty/ta, and a VisionIO interface",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
        ],
        taughtSnippetSummaries: [
          "VisionIO.java: interface with VisionIOInputs (hasTarget, tx, ty, ta) and updateInputs(inputs).",
          "VisionIOLimelight.java: implements VisionIO by calling LimelightHelpers.getTV/getTX/getTY/getTA inside updateInputs.",
          "VisionIOSim.java: no-op stub that always reports hasTarget = false.",
        ],
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/apis/limelight-lib",
          "https://limelightlib-wpijava-reference.limelightvision.io/frc/robot/LimelightHelpers.html",
          "https://docs.limelightvision.io/docs/docs-limelight/apis/complete-networktables-api",
        ],
      },
    },
    {
      id: "practice-vision-io-aim-command",
      title: "Build VisionIO + closed-loop aim command",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
        ],
        taughtSnippetSummaries: [
          "Vision.java: subsystem owning a VisionIO, calling updateInputs() in periodic(), exposing hasTarget()/getTx().",
          "AimAtTarget.java: PIDController.calculate(tx, 0) negated and clamped, plus a minimum-command constant, fed to drivetrain rotation.",
        ],
        exerciseSummary:
          "Implement VisionIO/VisionIOLimelight, a Vision subsystem, and an AimAtTarget PID " +
          "command (with minimum-command term) wired to a hold-to-aim button; validate the " +
          "robot/sim heading centers tx within about +/-1-2 degrees without oscillating or stalling.",
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/tutorials/tutorial-aiming-with-visual-servoing",
        ],
      },
    },
    {
      id: "lecture-megatag-pose-estimation",
      title: "MegaTag/MegaTag2 pose estimation concepts",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
          "MegaTag1 single-tag pose ambiguity (PnP)",
          "MegaTag2 + SetRobotOrientation (gyro heading constrains the solution)",
          "asymmetric standard deviations: trust vision x/y, distrust vision theta under MegaTag2",
          "vision update rejection: 0 tags, high ambiguity, high angular velocity",
        ],
        taughtSnippetSummaries: [
          "No new code this segment - concepts only (MegaTag1 vs. MegaTag2, SetRobotOrientation call order).",
        ],
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltag-robot-localization",
          "https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltag-robot-localization-megatag2",
        ],
      },
    },
    {
      id: "lecture-fusing-vision-pose",
      title: "Fusing vision pose into the pose estimator",
      mode: "lecture",
      aiContext: {
        sectionType: "demo",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
          "MegaTag1 single-tag pose ambiguity (PnP)",
          "MegaTag2 + SetRobotOrientation (gyro heading constrains the solution)",
          "asymmetric standard deviations: trust vision x/y, distrust vision theta under MegaTag2",
          "vision update rejection: 0 tags, high ambiguity, high angular velocity",
          "addVisionMeasurement(pose, timestamp, stdDevs)",
          "capture/publish timestamp vs. Timer.getFPGATimestamp() (latency compensation)",
          "VecBuilder.fill std-dev heuristic (distance/tag-count scaling)",
          "guard pattern before calling addVisionMeasurement (hasTarget && tagCount > 0)",
        ],
        taughtSnippetSummaries: [
          "Drivetrain.java periodic() excerpt: guarded addVisionMeasurement(visionInputs.estimatedPose, visionInputs.timestampSeconds, VecBuilder.fill(...)).",
        ],
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/tutorials/tutorial-swerve-pose-estimation",
          "https://docs.wpilib.org/en/stable/docs/software/advanced-controls/state-space/state-space-pose-estimators.html",
          "https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/math/estimator/SwerveDrivePoseEstimator.html",
          "https://github.wpilib.org/allwpilib/docs/release/java/edu/wpi/first/math/estimator/DifferentialDrivePoseEstimator.html",
        ],
      },
    },
    {
      id: "practice-fusion-validation",
      title: "Fusion hands-on + validation",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
          "MegaTag1 single-tag pose ambiguity (PnP)",
          "MegaTag2 + SetRobotOrientation (gyro heading constrains the solution)",
          "asymmetric standard deviations: trust vision x/y, distrust vision theta under MegaTag2",
          "vision update rejection: 0 tags, high ambiguity, high angular velocity",
          "addVisionMeasurement(pose, timestamp, stdDevs)",
          "capture/publish timestamp vs. Timer.getFPGATimestamp() (latency compensation)",
          "VecBuilder.fill std-dev heuristic (distance/tag-count scaling)",
          "guard pattern before calling addVisionMeasurement (hasTarget && tagCount > 0)",
          "extending VisionIOInputs with estimatedPose/timestampSeconds/tagCount",
        ],
        taughtSnippetSummaries: [
          "VisionIOInputs extended fields: Pose2d estimatedPose, double timestampSeconds, int tagCount.",
        ],
        exerciseSummary:
          "Extend VisionIOInputs with MegaTag2 pose fields, call SetRobotOrientation before " +
          "reading the pose, and guard-call addVisionMeasurement from the drivetrain's " +
          "periodic loop; validate the pose estimator corrects toward a tag's known position " +
          "and that too-low std devs visibly cause jitter.",
        docsLinks: [
          "https://docs.limelightvision.io/docs/docs-limelight/tutorials/tutorial-swerve-pose-estimation",
          "https://docs.limelightvision.io/docs/docs-limelight/pipeline-apriltag/apriltag-robot-localization-megatag2",
        ],
      },
    },
    {
      id: "lecture-photonvision-capstone-recap",
      title: "PhotonVision vs. Limelight, wrap-up, capstone recap",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
          "MegaTag1 single-tag pose ambiguity (PnP)",
          "MegaTag2 + SetRobotOrientation (gyro heading constrains the solution)",
          "asymmetric standard deviations: trust vision x/y, distrust vision theta under MegaTag2",
          "vision update rejection: 0 tags, high ambiguity, high angular velocity",
          "addVisionMeasurement(pose, timestamp, stdDevs)",
          "capture/publish timestamp vs. Timer.getFPGATimestamp() (latency compensation)",
          "VecBuilder.fill std-dev heuristic (distance/tag-count scaling)",
          "guard pattern before calling addVisionMeasurement (hasTarget && tagCount > 0)",
          "extending VisionIOInputs with estimatedPose/timestampSeconds/tagCount",
          "PhotonVision as the OSS alternative (PhotonCamera/PhotonTrackedTarget/PhotonPoseEstimator)",
          "vendor decision criteria: cost, setup effort, hardware flexibility, support model",
          "capstone recap: Lessons 1-5 as one competitive robot codebase",
        ],
        taughtSnippetSummaries: [
          "No new code this segment - comparison table and capstone recap only.",
        ],
        docsLinks: [
          "https://docs.photonvision.org/en/latest/docs/description.html",
          "https://docs.photonvision.org/en/latest/docs/examples/poseest.html",
        ],
      },
    },
    {
      id: "practice-common-pitfalls",
      title: "Common Pitfalls",
      mode: "practice",
      aiContext: {
        sectionType: "reading",
        taughtConcepts: [
          "vision as an IO-abstracted sensor (same category as Lesson 3's GyroIO)",
          "targeting (tx/ty PID, no field coordinates) vs. localization (fused Pose2d)",
          "wheel/gyro odometry drift over a match",
          "vision as a periodic correction on top of odometry, not a replacement",
          "Limelight web UI: Input/Output tabs",
          "Fiducial Markers pipeline type, AprilTag family 36h11, tag size",
          "exposure / Detector Downscale / Quality Threshold tuning",
          "multiple saved pipelines + setPipelineIndex()",
          "LimelightHelpers static API (getTX/getTY/getTA/getTV)",
          "MegaTag/MegaTag2 pose reads (getBotPoseEstimate_wpiBlue[_MegaTag2])",
          "VisionIO interface + VisionIOInputs (Lesson 3 IO pattern applied to a camera)",
          "VisionIOLimelight / VisionIOSim real-vs-sim split",
          "Vision subsystem wrapping a VisionIO",
          "AimAtTarget: PIDController on tx with setpoint 0",
          "minimum-command term to defeat static-friction deadband",
          "MegaTag1 single-tag pose ambiguity (PnP)",
          "MegaTag2 + SetRobotOrientation (gyro heading constrains the solution)",
          "asymmetric standard deviations: trust vision x/y, distrust vision theta under MegaTag2",
          "vision update rejection: 0 tags, high ambiguity, high angular velocity",
          "addVisionMeasurement(pose, timestamp, stdDevs)",
          "capture/publish timestamp vs. Timer.getFPGATimestamp() (latency compensation)",
          "VecBuilder.fill std-dev heuristic (distance/tag-count scaling)",
          "guard pattern before calling addVisionMeasurement (hasTarget && tagCount > 0)",
          "extending VisionIOInputs with estimatedPose/timestampSeconds/tagCount",
          "PhotonVision as the OSS alternative (PhotonCamera/PhotonTrackedTarget/PhotonPoseEstimator)",
          "vendor decision criteria: cost, setup effort, hardware flexibility, support model",
          "capstone recap: Lessons 1-5 as one competitive robot codebase",
        ],
        exerciseSummary:
          "Reference list of the ten most common Lesson 5 mistakes (networking, exposure, " +
          "tv/tx gating, PID oscillation/stall, std-dev misconfiguration, timestamp misuse, " +
          "SetRobotOrientation/MegaTag1-vs-2 mixups) and their fixes.",
      },
    },
  ],
};

export default meta;
