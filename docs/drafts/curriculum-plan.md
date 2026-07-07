# FRC WPILib Programming Curriculum — Course Plan

**Audience:** Students competing in FRC and adjacent competitions (e.g. CSP-style events). They already have solid general programming/algorithmic fundamentals — comfortable with OOP, some data structures — but vary in "real-world" software engineering experience (build tooling, git, larger codebases). This is their first exposure, or an early exposure, to FRC-specific robot programming with WPILib in Java.

**Format:** Live, mentor-led sessions, ~2-3 hours each. Each session is lecture/demo followed by hands-on practice on the students' own machines against a shared project template/scaffold. Five sessions total, fixed scope below.

---

## 1. Course-level learning objectives

By the end of the five sessions, a student should be able to:

1. Explain the anatomy of a WPILib robot project and the difference between the `TimedRobot` iterative model and the command-based framework, and build a simple robot program using command-based from scratch.
2. Explain, tune, and apply PID control (and CTRE Motion Magic trapezoidal profiling) to velocity and position control problems on a simulated mechanism, using both REV and CTRE motor controller APIs.
3. Structure a whole competitive robot codebase using an IO/HAL abstraction layer (interface + real/sim/replay implementations, AdvantageKit-style), with multiple subsystems, centralized constants, and a simulation-first workflow.
4. Build and tune autonomous routines using PathPlannerLib, including on-the-fly path following and choosing between pre-planned autos and pathfinding.
5. Add camera-based vision targeting (Limelight, with PhotonVision noted as an open-source alternative) and fuse vision-based pose estimates with wheel odometry for more accurate robot pose.

## 2. How the lessons build on each other

The five lessons are a deliberate ladder, each depending on the previous:

- **Lesson 1 (Structure)** establishes the vocabulary and skeleton every later lesson lives inside: `Robot`/`RobotContainer`, `Subsystem`, `Command`, and the project/deploy/sim workflow. Nothing in lessons 2-5 makes sense without this.
- **Lesson 2 (Closed-loop control)** takes a bare subsystem from Lesson 1 and makes it *do something precise* — velocity/position control on a motor, which is the actuation primitive every later mechanism (drivetrain, arm, shooter) needs.
- **Lesson 3 (IO structure)** steps back from "one subsystem" to "the whole robot." It teaches the abstraction pattern (IO interfaces + real/sim/replay implementations) that lets the closed-loop subsystems from Lesson 2 be tested in simulation and swapped between hardware and sim/replay without touching command logic. This is the architectural backbone lessons 4 and 5 are built on top of.
- **Lesson 4 (Autonomous & path planning)** is the first payoff of the stack: it uses the command-based structure (1), closed-loop drivetrain control (2), and a properly IO-abstracted, simulation-testable drivetrain subsystem (3) to run autonomous routines. Path following is fundamentally "PID/Motion-Magic-style control loops, but the setpoint comes from a trajectory sampler instead of a human" — a direct extension of Lesson 2's content.
- **Lesson 5 (Vision & pose estimation)** is the capstone: a camera is *just another IO-abstracted sensor* (reusing the Lesson 3 pattern), and its output (targeting corrections, pose estimates) feeds back into the same closed-loop control and pose-estimation/odometry machinery used for autonomous in Lesson 4. It closes the loop between "where am I" (odometry + vision) and "what do I do about it" (closed-loop targeting and drive control).

This progression intentionally moves: **structure → control → architecture → applied autonomy → applied perception**, so each advanced lesson is a recombination of earlier material rather than a disconnected new topic.

## 3. Chosen topics for Lessons 4 & 5 (and rejected alternatives)

**Lesson 4: Autonomous routines & path planning with PathPlannerLib.**
**Lesson 5: Vision-based targeting with Limelight (PhotonVision noted as OSS alternative) and pose estimation / sensor fusion.**

Rationale:

- Both topics have a **hard dependency on Lesson 3's IO/simulation-first pattern** — you cannot meaningfully develop or demo path following or vision-based pose correction live in a classroom without a simulated drivetrain and simulated (or logged/replayed) vision input, since students don't have a field or a physical robot in front of them. This makes 3→4/5 a natural teaching sequence rather than an arbitrary one.
- Both are **realistically scoped to 2-3 hours**: PathPlannerLib's GUI + `AutoBuilder` API gets a student from zero to a working simulated autonomous path in well under an hour of hands-on time, leaving room for lecture depth on holonomic vs. differential following and event markers. Limelight's pipeline UI + `LimelightHelpers` API is similarly fast to get "first blood" on, leaving lecture time for the pose-estimation math conceptually (without requiring students to derive it).
- Together they cover the two things every FRC competitive stack needs beyond basic teleop: **autonomous period competence** and **vision-corrected localization/aiming** — the two most common "make the robot dramatically more competitive" upgrades a rookie-to-intermediate programming student will implement after this course.
- Rejected: **Full swerve drive kinematics/odometry as its own dedicated lesson** — the math (inverse kinematics, module optimization) is valuable but front-loads a lot of linear-algebra/trig content that competes for time with the applied payoff we want in 4-5; instead, odometry/pose estimation is taught at the level needed to consume it (not derive swerve kinematics from scratch), using a generic/differential-style drivetrain example, with a note that the same pose-estimator APIs apply directly to swerve. **Advanced command composition (state machines/triggers)** was also considered, but its content is really an extension of Lesson 1/3 material (already touched on there) rather than a distinct payoff topic, so it's folded into Lessons 3-4 as needed rather than given a full lesson.

## 4. Prerequisite knowledge assumed

Students are assumed to already have, **before Lesson 1**:

- Solid Java fundamentals: classes, interfaces, inheritance, generics basics, lambdas/functional interfaces (used heavily in command-based), collections.
- Comfort reading/writing OOP code and basic design patterns (composition over inheritance, dependency injection by constructor) — not necessarily named as such, but comfortable with the mechanics.
- Basic familiarity with using an IDE (VS Code), git basics (clone/commit/push), and command-line comfort (running a build).
- No prior WPILib, control-theory, or FRC-specific knowledge is assumed — that is what the course teaches. Where a lesson needs light math (e.g. PID error terms, trapezoidal velocity profiles, 2D pose/rotation), the lecture notes must build the intuition from scratch rather than assuming it.
- A working WPILib VS Code extension install and a project template/scaffold provided by the mentor team (each lesson doc specifies what scaffold it needs).

## 5. Standard lesson template

Every lesson doc in `docs/drafts/lessons/lesson-{n}.md` MUST follow this structure, in this order, so the 5 docs are consistent and the web team can implement them uniformly:

```markdown
# Lesson N: <Title>

## Overview
- One paragraph: what this lesson covers and why it matters, in plain language.
- Learning objectives (bulleted, observable/testable — "student can ...").
- Prerequisites from prior lessons (explicitly named, e.g. "Lesson 1 §Subsystems").

## Session Agenda (Timed)
A table or list allocating the full 2-3 hour session (state the exact total, e.g. 165 min) into
segments, each tagged with type — [LECTURE] / [DEMO] / [HANDS-ON] / [BREAK/CHECKPOINT] — with
start/end offsets and duration, summing exactly to the stated session length.

## Segment Details
For each agenda segment in order:
### Segment N.k: <name> ([TYPE], <duration>)
- **Lecture/demo talking points** (if LECTURE/DEMO): actual explanatory bullets/script the mentor
  can speak from — not just headers. Include at least one analogy and at least one common
  misconception to preempt, per major concept.
- **Hands-on exercise** (if HANDS-ON): starter scaffold assumed, step-by-step task, and explicit
  success criteria (how the student/mentor verifies it worked).

## Reference Links
Authoritative links (docs.wpilib.org, CTRE Phoenix 6 docs, PathPlannerLib docs, Limelight docs,
REV docs, etc. as relevant), each with one line on why/when to consult it.

## Content Data Needed From Web Team
A concrete list for the page-implementing coding agent: code snippets to embed (language-tagged,
described precisely enough to write), diagrams to describe (with a plain-text description of what
the diagram must show), callout/aside boxes (warning/tip/misconception boxes), and any interactive
widget ideas, each tagged with which segment they belong to.

## Common Pitfalls / FAQ
Bulleted list of issues students commonly hit doing this lesson's hands-on work, and the fix.
```

Formatting conventions all lesson docs should share:
- Minute allocations are given as ranges like `[0:00–0:15]` relative to session start.
- Segment types use the bracketed tags above verbatim so they're greppable/stylable by the web team.
- Code snippets in "Content Data Needed" are described with target filename + purpose, not just "a snippet."
- All external links must be verified real/current (not invented) — prefer `docs.wpilib.org/en/stable/...`, `pathplanner.dev/...`, `docs.limelightvision.io/...`, CTRE's `v6.docs.ctr-electronics.com`, and `docs.revrobotics.com`.

## 6. Lesson-to-scaffold mapping (for continuity across docs)

To avoid contradictions between lesson docs, all five assume a shared, evolving project template lineage:

- **Lesson 1 scaffold:** a fresh WPILib command-based project created live via the VS Code extension (no prior scaffold — this lesson creates it).
- **Lesson 2 scaffold:** a provided project with one drive-like or arm-like subsystem stubbed (motor controller wired up, no closed-loop control yet) — builds on Lesson 1's structure.
- **Lesson 3 scaffold:** a provided multi-subsystem project *without* IO abstraction yet (direct hardware calls in subsystems) that students refactor into the IO pattern — reuses closed-loop subsystems from Lesson 2's pattern.
- **Lesson 4 scaffold:** a provided project with a fully IO-abstracted, simulation-ready swerve or differential drivetrain (output of Lesson 3's pattern) that students add PathPlannerLib autonomous routines to.
- **Lesson 5 scaffold:** the Lesson 4 project plus a drivetrain pose estimator already in place, to which students add a Limelight IO implementation and fuse vision measurements into pose estimation.

Each lesson doc should state its scaffold assumption explicitly in its Overview section, consistent with the above, so the web/coding team can plan starter-repo branches per lesson.
