# wpilib-spike (Day-0 spike — throwaway, kept for reference)

The one-off spike that validated the WPILib-in-`code-server` approach end-to-end before the
production build-out. **This is not production code** — it is deliberately simple (no non-root
user, no pinned versions, no warmed cache, `--auth none`). Its findings and verdict live in
[`docs/drafts/day0-spike-results.md`](../../docs/drafts/day0-spike-results.md); the production
image it justified is [`infra/wpilib-container`](../wpilib-container).

## What's here

- `Dockerfile` — minimal `eclipse-temurin:17-jdk-jammy` + code-server + the 4 Java-track Open VSX
  extensions.
- `run.sh` — start the spike container with ports 8080 (code-server) and 3300 (HALSimWS) mapped
  and the mainland-China proxy env wired in.
- `reference-build.gradle` — the hand-authored, **confirmed-buildable** GradleRIO 2026.2.1 /
  Gradle 8.9 / JDK 17 `build.gradle` with HALSimWS enabled. The production templates descend from
  this (adapted to team 6941's TalonFX + AdvantageKit house style).
- `host-scripts/` — Node/Playwright helpers used from the host during the spike:
  `create_project.js`, `drive_wizard.js` (drive the extension's project wizard),
  `check_halsimws.js` (plain `ws` client that reads HALSimWS frames from outside the container).
- `*.log` — captured build/gradle output from the spike runs.

## Reproduce the spike (optional)

```bash
# from repo root
docker build \
  --build-arg HTTP_PROXY=http://host.docker.internal:15236 \
  --build-arg HTTPS_PROXY=http://host.docker.internal:15236 \
  -t wpilib-spike:latest infra/wpilib-spike
bash infra/wpilib-spike/run.sh
# code-server: http://localhost:8080   HALSimWS (while a sim runs): ws://localhost:3300/wpilibws
```

## Key findings (see day0-spike-results.md for the full write-up)

1. **Viable.** code-server runs the real WPILib/Java extensions from Open VSX (no C++
   entanglement); the extension's webview "Create project" wizard works once Workspace Trust is
   disabled; a current WPILib project builds on JDK 17 and simulates headlessly via HALSimWS
   (port 3300, `/wpilibws`), reachable as a plain WebSocket from outside the container.
2. **The extension's generated project is permanently unbuildable** (stale 2021 GradleRIO on a
   deleted upstream artifact) — so lesson templates must come from a current, verified
   `build.gradle`, **not** the wizard. `reference-build.gradle` is that baseline.
3. `"security.workspace.trust.enabled": false` is **load-bearing** — baked into the production
   image's default user settings.

> Migration note: the production build (`infra/wpilib-container`) supersedes everything here. The
> spike image (`wpilib-spike:latest`) and this directory are retained only as a reproducible
> reference; nothing at runtime depends on them.
