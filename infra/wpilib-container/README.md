# wpilib-container — production WPILib lesson image

The per-student `code-server` container for the FRC WPILib tutorial. One running container
per active `(student, lesson)` session; the [orchestrator](../../services/wpilib-orchestrator)
starts/stops them and proxies traffic. This is the **production** image — distinct from the
throwaway [`infra/wpilib-spike`](../wpilib-spike) that validated the approach on Day 0.

## What's baked in

- `eclipse-temurin:17-jdk-jammy` + `code-server` + the four **Java-track** Open VSX extensions
  (`wpilibsuite.vscode-wpilib`, `redhat.java`, `vscjava.vscode-java-debug`,
  `vscjava.vscode-gradle`). **No C++ extension** — avoids the `ms-vscode.cpptools` license
  lockdown against non-Microsoft builds.
- **Workspace Trust disabled** in the default `code-server` user settings
  (`config/code-server-user-settings.json`). Load-bearing: the Day-0 spike found WPILib
  commands silently vanish from the Command Palette otherwise.
- **5 lesson templates** (`lessons/01..05`), one Gradle project each, assembled from a shared
  `template-base/` + per-lesson README overlay. House style follows **team 6941**
  ([2025-competition-robot](https://github.com/frc6941/2025-competition-robot)):
  command-based, **CTRE Phoenix 6 (TalonFX)**, **AdvantageKit `@AutoLog` IO layering**
  (`IO` interface / `IOReal` / `IOSim` / `Subsystem`), `LoggedRobot`. See
  `template-base/src/main/java/frc/robot/subsystems/roller/` for the canonical pattern.
- Pinned to the **2026** season: GradleRIO 2026.2.1, Phoenix 6 26.3.0, AdvantageKit 26.0.2,
  Gradle 8.9, JDK 17. Team number **6941**.
- **Warmed Gradle/GradleRIO cache** for BOTH `build` and `simulateJava` (two distinct download
  sets — confirmed in the spike), so students never wait on a first-build download in class.
- Headless simulation via **HALSimWS** (`wpi.sim.addWebsocketsServer`), port **3300**, path
  **`/wpilibws`** — no desktop Sim GUI (the container has no display).

## Build

Mainland-China host (through the local proxy — reachable from inside the build as
`host.docker.internal:15236`):

```bash
docker build \
  --build-arg WPILIB_PROXY=http://host.docker.internal:15236 \
  -t wpilib-lesson:latest infra/wpilib-container
```

Normal (non-proxied) network — omit the build arg:

```bash
docker build -t wpilib-lesson:latest infra/wpilib-container
```

First build takes ~10-20 min (apt + code-server + extensions, then downloading and warming the
full WPILib/Phoenix6/AdvantageKit dependency sets for `build` and `simulateJava`). The
`warm-cache.sh` step prints a per-lesson `BUILD OK/FAIL` report and a `SIMWARM OK` line near the
end of the build log; lesson `01` failing to build fails the whole image on purpose.

## Run one container by hand (for testing without the orchestrator)

```bash
docker run --rm -e LESSON_ID=02-closed-loop-control -p 8080:8080 -p 3300:3300 wpilib-lesson:latest
# code-server: http://localhost:8080   (open the pre-baked lesson project)
# then in the IDE run "WPILib: Simulate Robot Code" (or ./gradlew simulateJava)
# HALSimWS telemetry: ws://localhost:3300/wpilibws  (only while a sim is running)
```

`LESSON_ID` selects which pre-baked project opens (`01-wpilib-structure` …
`05-vision-pose-estimation`); it defaults to lesson 01.

> Auth: the container runs code-server with `--auth none` on purpose. It is only ever reached
> through the orchestrator's token-checked reverse proxy, never exposed directly. Do not publish
> port 8080 to a public interface.

## What was intentionally simplified / deferred

The task allowed "a shared, correct, current base project per lesson" rather than five fully
distinct scaffolds. What that means here:

- **All 5 lessons ship the same buildable base** (TalonFX + AdvantageKit `roller` example),
  differentiated by their `README.md` and by the lesson's own `practice.mdx`. Lesson-specific
  starter subsystems (a flywheel for L2, a second IO-layered mechanism for L3, a drivetrain for
  L4/L5) are described in each lesson README as the exercise, not pre-written — the `roller`
  example is the worked reference they follow.
- **Third-party vendordeps beyond Phoenix 6 + AdvantageKit are not pre-baked**: PathPlanner
  (L4), and the vision stack (L5 uses **Limelight** — `LimelightHelpers` + MegaTag2, per team
  6941's `event_Shanghai` branch — not PhotonVision). Adding these means dropping their
  vendordep JSON into `template-base/vendordeps/` and re-running the build so the cache re-warms.
  They were left out to keep the warm-cache build lean and robust; the IO pattern for wiring them
  is identical to `roller/`.
- **No full swerve drivetrain.** Team 6941's real robot uses swerve + MapleSim; that's a large,
  version-sensitive dependency surface out of scope for a lesson starter.

## Pre-class checklist (mentor)

See [`../../services/wpilib-orchestrator/README.md`](../../services/wpilib-orchestrator/README.md#classroom-deployment)
for the full deployment + pre-class checklist (pre-build the image, load-test with the real
student count, keep the local-install fallback available).
