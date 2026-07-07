import type { LessonMeta } from "@/lib/types";

/**
 * Placeholder structural metadata for Lesson 5.
 *
 * NOTE — same folder-name/content mismatch as Lesson 4, flagged rather than silently
 * resolved: ARCHITECTURE.md §6 names this folder `05-advanced-patterns`, but
 * `docs/drafts/curriculum-plan.md` makes Lesson 5 "Vision-based targeting (Limelight) and
 * pose estimation / sensor fusion" — the capstone, not a generic "advanced patterns"
 * lesson. This file's content is for the *actual* Lesson 5 topic (vision + pose
 * estimation); only the on-disk folder name follows ARCHITECTURE.md §6 literally.
 */
export const meta: LessonMeta = {
  id: "05-advanced-patterns",
  number: 5,
  title: "Vision & Pose Estimation",
  summary:
    "The capstone: a camera is just another IO-abstracted sensor (Lesson 3's pattern), " +
    "whose output (targeting corrections, pose estimates) feeds the same closed-loop " +
    "control and pose-estimation machinery used for autonomous in Lesson 4 — closing the " +
    "loop between 'where am I' (odometry + vision) and 'what do I do about it.'",
  objectives: [
    // TODO(lesson-5 coding agent): expand/replace from docs/drafts/lessons/lesson-5.md Overview.
    "Add camera-based vision targeting (Limelight, PhotonVision noted as an OSS alternative).",
    "Fuse vision-based pose estimates with wheel odometry for more accurate robot pose.",
    "Implement a VisionIO abstraction consistent with Lesson 3's IO pattern.",
  ],
  prerequisites: [
    "Lesson 3 - IO abstraction pattern (a camera is implemented as another IO-abstracted sensor).",
    "Lesson 4 - Autonomous & pose-estimation machinery this lesson feeds vision measurements into.",
  ],
  totalMinutes: 165,
  // TODO(lesson-5 coding agent): replace with the real timed agenda from
  // docs/drafts/lessons/lesson-5.md Session Agenda table.
  agenda: [
    { id: "5.1", label: "Lecture: vision targeting & pose estimation concepts", minutes: 30, type: "lecture" },
    { id: "5.2", label: "Demo: Limelight pipeline + LimelightHelpers API", minutes: 30, type: "demo" },
    { id: "5.3", label: "Break", minutes: 10, type: "break" },
    { id: "5.4", label: "Hands-on: implement VisionIO and fuse pose estimates", minutes: 65, type: "hands-on" },
    { id: "5.5", label: "Wrap-up, Q&A, course recap", minutes: 30, type: "lecture" },
  ],
  exercises: [
    {
      id: "ex-5-vision-io",
      title: "Implement a VisionIO and fuse pose estimates",
      summary: "TODO: port from docs/drafts/lessons/lesson-5.md.",
    },
  ],
  sections: [
    {
      id: "lecture-vision-pose",
      title: "Vision as an IO-abstracted sensor",
      mode: "lecture",
      aiContext: {
        sectionType: "reading",
        // TODO(lesson-5 coding agent): fill in once lecture.mdx is ported.
        taughtConcepts: ["Limelight", "pose estimation", "sensor fusion"],
      },
    },
    {
      id: "practice-vision-io",
      title: "Implement VisionIO & fuse pose estimates",
      mode: "practice",
      aiContext: {
        sectionType: "exercise",
        taughtConcepts: ["VisionIO", "pose estimator"],
        exerciseSummary: "TODO: port from docs/drafts/lessons/lesson-5.md.",
      },
    },
  ],
};

export default meta;
