# Day-0 Spike Results — code-server + WPILib Java-only Container

Status: COMPLETE

Companion to `docs/drafts/wpilib-embed.md` §6.1 / §8.1 / §8.5. This spike does not
re-derive anything already verified there (extension manifest, Open VSX
publication, C++ license lockdown, HALSimWS existence) — it only tests whether
the *runtime* actually works end-to-end, and it surfaced one significant risk
the design doc did not anticipate (see §4 and Verdict).

Environment: Windows 11 host, Docker Desktop 29.1.2, mainland-China network via
local proxy `http://127.0.0.1:15236` (host) / `http://host.docker.internal:15236`
(from inside containers, confirmed correct — `127.0.0.1` does not work from
inside a container, exactly as flagged as a risk in the task brief).

Spike artifacts: `infra/wpilib-spike/` (Dockerfile, `run.sh`, host-side
Playwright/Node scripts under `host-scripts/`). All throwaway/spike-quality,
not production code, but reusable as a starting point.

Image left tagged locally: `wpilib-spike:latest` (2.42GB, no warmed Gradle
cache). Container was stopped and removed after the spike
(`docker stop wpilib-spike && docker rm wpilib-spike`).

---

## 1. Build the container image

**Result: SUCCESS.**

Built `infra/wpilib-spike/Dockerfile` (base: `eclipse-temurin:17-jdk-jammy`):

```
docker build --build-arg HTTP_PROXY=http://host.docker.internal:15236 \
              --build-arg HTTPS_PROXY=http://host.docker.internal:15236 \
              -t wpilib-spike:latest .
```

- Total build time: **9m39s**. Breakdown: `apt-get update && apt-get install
  curl git unzip ca-certificates` ~285s (direct, unproxied — this machine's
  access to `archive.ubuntu.com`/`security.ubuntu.com` works without the
  proxy, just slowly); `curl code-server.dev/install.sh | sh` (pulls the
  code-server `.deb` from a GitHub release) ~78s; installing all four
  extensions from Open VSX ~102s combined (`redhat.java` alone was 47s —
  by far the largest).
- Final image size: **2.42GB** (before any Gradle cache warming).
- All 4 extensions (`wpilibsuite.vscode-wpilib`, `redhat.java`,
  `vscjava.vscode-java-debug`, `vscjava.vscode-gradle`) installed cleanly
  from Open VSX with no dependency errors and no C++ extension pulled in
  transitively — confirms the design doc's claim that the Java-only track
  has no `ms-vscode.cpptools` entanglement.
- **New finding, not in the design doc:** Open VSX currently serves
  `wpilibsuite.vscode-wpilib` at **v2021.3.1** — several years behind
  WPILib's current 2026-season release (2026.2.1 as of this writing). This
  is the root cause of the most important finding of the whole spike (see
  §4 and Verdict).

## 2. Start container, load code-server UI, confirm WPILib extension active

**Result: SUCCESS, with one significant fix required (Workspace Trust).**

- Started via `infra/wpilib-spike/run.sh`
  (`docker run -d -p 8080:8080 -p 3300:3300 ...`, with proxy env vars and
  `GRADLE_OPTS` passed through for later steps).
- `curl http://127.0.0.1:8080/` initially returned confusing `503`s — this
  turned out to be the **host's own proxy** intercepting `localhost` traffic
  (this machine's `HTTP_PROXY`/`HTTPS_PROXY` are global env vars; curl/Node
  don't bypass them for localhost automatically). Fixed with
  `curl --noproxy '*'` / `NO_PROXY=localhost,127.0.0.1`. Not a code-server or
  container problem — noted here so it isn't mis-diagnosed as one later.
- Once bypassed, `http://127.0.0.1:8080/` returns the real VS Code Web
  workbench HTML (200, after a 302 redirect). `docker exec wpilib-spike
  code-server --list-extensions --show-versions` confirmed all four:
  ```
  redhat.java@1.55.0
  vscjava.vscode-gradle@3.18.0
  vscjava.vscode-java-debug@0.59.0
  wpilibsuite.vscode-wpilib@2021.3.1
  ```
- Loaded the UI with a headless Playwright/Chromium browser
  (`infra/wpilib-spike/host-scripts/create_project.js`), standing in for a
  student's browser since no human was available in this environment to
  click through it. Confirmed `.monaco-workbench` actually initializes
  (not just static HTML), and that opening the Extensions view
  (`Extensions: Show Installed Extensions`) lists WPILib as installed
  **and active**.
- **Important fix required:** on first load, the container's workspace
  folder (`/root/projects`) is untrusted by default, and VS Code's
  **Workspace Trust** feature runs extensions in a restricted mode that
  silently drops most contributed commands from the Command Palette —
  typing "WPILib: Create a new project" matched nothing, and the top
  autocomplete entry (an unrelated "Terminal: Create New Terminal..."
  command) executed instead. This is a real landmine the design doc did not
  call out. **Fix:** disable Workspace Trust in the image's default user
  `settings.json` (appropriate here since students never choose which
  folder to open — we control it):
  ```json
  { "security.workspace.trust.enabled": false }
  ```
  After writing this (`/root/.local/share/code-server/User/settings.json`)
  and restarting the container, the WPILib command appeared correctly.
  **This should be baked into the production Dockerfile as a default.**

## 3. WPILib "Create a new project" via command palette (the riskiest step)

**Result: SUCCESS — the webview renders and fully functions inside code-server.**

This was the step the design doc explicitly flagged as the single riskiest,
unverified link (VS Code webviews sometimes behave differently under
`code-server` than desktop VS Code).

- After the Workspace Trust fix, invoking `WPILib: Create a new project`
  from the Command Palette (scripted `F1` + type + Enter, standing in for a
  student's keyboard/mouse) correctly opened a new editor tab ("WPILib
  Project Creator") containing the extension's actual webview wizard.
- Screenshot confirms full, correctly-styled UI: WPILib logo, "Welcome to
  WPILib New Project Creator" heading, three step buttons ("Select a
  project type", "Select a language", "Select a project base"), a "Base
  Folder" field with a folder-picker button, "Project Name" and "Team
  Number" text inputs (in red, required), a "Create a new folder?"
  checkbox, an "Enable Desktop Support" checkbox, and a "Generate Project"
  button — all visibly interactive, not a broken/blank webview.
- Driving the wizard end-to-end (`infra/wpilib-spike/host-scripts/drive_wizard.js`)
  to click through Template > Java > a project template, fill in the
  folder/name/team fields, and click "Generate Project" produced a
  **complete, valid, real WPILib Command-based Java project** on disk:
  `build.gradle` (GradleRIO 2021.3.1, matching the installed extension),
  `settings.gradle`, `gradlew`/`gradlew.bat`, `vendordeps/WPILibNewCommands.json`,
  `.wpilib/wpilib_preferences.json`, `.vscode/{settings,launch}.json`, and a
  full `src/main/java/frc/robot/` tree (`Robot.java`, `RobotContainer.java`,
  `Constants.java`, `Main.java`, `commands/ExampleCommand.java`,
  `subsystems/ExampleSubsystem.java`) — a real TimedRobot + Command-based
  skeleton, not a stub.
- **Automation caveat:** the scripted Playwright automation driving the
  nested webview iframe was flaky (some button-click steps reported
  locator timeouts even though the project was still generated correctly,
  most likely due to VS Code webviews' nested-iframe structure confusing
  frame-matching heuristics). This is an artifact of scripting the
  interaction without a human clicking a mouse, not a fault in the
  extension or code-server — the underlying mechanism (webview rendering +
  command execution inside code-server) is conclusively confirmed working.

## 4. Build + headless simulate the generated project

**Result: the wizard-generated (2021.3.1) project is PERMANENTLY UNBUILDABLE.
A hand-authored current (2026.2.1) project builds and simulates successfully.**
This is the most important finding of the spike.

### 4a. The extension-generated project is broken, in two independent ways

1. Its pinned `gradle-wrapper.properties` specifies **Gradle 6.0.1**, which
   crashes immediately on JDK 17:
   ```
   java.lang.NoClassDefFoundError: Could not initialize class
   org.codehaus.groovy.vmplugin.v7.Java7
   ```
   Gradle 6.0.1 does not support JDK 14+. Installing a secondary JDK 11
   (`apt-get install openjdk-11-jdk-headless`) and pointing Gradle at it via
   `gradle.properties` (`org.gradle.java.home=/usr/lib/jvm/java-11-openjdk-amd64`)
   fixes this specific crash.
2. Even with JDK 11, the build fails permanently:
   ```
   Could not find org.ajoberstar.grgit:grgit-core:3.0.0.
   Required by: ... edu.wpi.first:GradleRIO:2021.3.1 > edu.wpi.first:native-utils:2021.0.5
   ```
   Confirmed via direct `curl` that this exact artifact now **404s** on the
   Gradle Plugin Portal — it has been removed upstream. This is not a
   network/proxy issue (confirmed reachable for other artifacts at the same
   moment) and is not fixable from our side. **The 2021.3.1-era project that
   the current Open VSX extension generates cannot be built today, full
   stop**, independent of JDK version.

This is the "GradleRIO/vendordep version drift" risk the design doc named in
§8.3, but it manifests far more severely than described there ("cache goes
stale") — it is "this exact template is permanently dead," discovered on the
very first attempt, not after some future WPILib version bump.

### 4b. Mentor-directed pivot: don't trust the extension's generated project; use a current toolchain directly (like IntelliJ IDEA / plain-Gradle FRC workflows do)

Mid-spike, the mentor pointed out that the extension itself may not be the
right thing to depend on for a working build, and drew the comparison to how
FRC teams using IntelliJ IDEA build/simulate WPILib code today: IntelliJ has
no WPILib plugin at all — it just opens a Gradle project and runs Gradle
tasks directly. The extension's wizard is a convenience for scaffolding, not
a runtime dependency for building/simulating. This reframing was tested
directly and is now the core recommendation:

- **Attempt A** — bump the *existing* wizard-generated project's plugin
  version to current GradleRIO (2025.3.2) and Gradle to 8.9, keeping its
  auto-generated `vendordeps/WPILibNewCommands.json` from 2021: **fails**
  with a hard, intentional GradleRIO validation error (vendordep year
  mismatch — GradleRIO validates that vendordep JSON files match the
  project's WPILib year and refuses to proceed otherwise). Confirms you
  cannot simply re-version an old generated project; the vendordep files
  themselves must be current.
- **Attempt B** — hand-author a minimal, current, bare `TimedRobot` project
  from scratch (no vendordeps at all — sidesteps the year-validation issue
  entirely), using:
  - `GradleRIO 2025.3.2`, Gradle wrapper `8.9`, JDK 17 (no secondary JDK
    needed): **`BUILD SUCCESSFUL in 2m 21s`** (first-ever cold run: Gradle
    8.9 distribution + all roboRIO/native artifacts fresh-downloaded).
  - Retargeted to **`GradleRIO 2026.2.1`** (the version the mentor actually
    needs — confirmed as the current, real 2026-season release, released
    Jan 2026) with `projectYear: "2026"`: **`BUILD SUCCESSFUL in 1m 59s`**
    (fresh download of all 2026.2.1-specific artifacts; Gradle 8.9 itself
    reused from the prior step's cache).
  - JDK 17 remains the correct runtime for the 2026 season (confirmed via
    multiple current WPILib GitHub issue reports referencing "Java Version:
    17" on 2026 projects).

This confirms the mentor's proposed mitigation works: **treat the WPILib VS
Code extension as an editing/scaffolding convenience only, and source actual
lesson-template `build.gradle`/vendordep content from a current, verified
source (a maintained template repo, or hand-authored/verified against a real
current team repo) rather than from what the (stale) Open VSX-published
extension generates.** This is also literally what `wpilib-embed.md` §6.2
already recommended for the production image ("bake in the 5 lesson
template projects... clone them from a pinned repo/tag") — this spike shows
that recommendation is not just good practice but a **hard requirement**,
not an optional enhancement.

### 4c. Headless simulateJava with HALSimWS: SUCCESS

Using the hand-authored current (2026.2.1) project, with `build.gradle`
configured as:
```gradle
wpi.sim.addWebsocketsServer().defaultEnabled = true
wpi.sim.addDriverstation().defaultEnabled = true
wpi.java.configureExecutableTasks(jar)   // required for simulateJava's exec task to find the main class
```
(No `wpi.sim.addGui()` — deliberately omitted so nothing tries to open a
display.)

`./gradlew simulateJava --no-daemon` produced:
```
> Task :simulateJavaRelease
HAL Extensions: Attempting to load: libhalsim_ws_server
Websocket WS Server Initializing.
Listening at http://localhost:3300
WebSocket URI: /wpilibws
HAL Extensions: Successfully loaded extension
HAL Extensions: Attempting to load: libhalsim_ds_socket
DriverStationSocket Initialized!
********** Robot program starting **********
NT: Listening on NT3 port 1735, NT4 port 5810
Spike robot: robotInit
********** Robot program startup complete **********
Default simulationPeriodic() method... Override me!
```
Fully headless — no display/Xvfb needed, exactly as the design doc predicted
for the HALSimWS path. Port 3300 and path `/wpilibws` match exactly what was
predicted from allwpilib's own `hardware_ws_api.md` documentation before
this spike started.

One implementation snag along the way, noted for the production build:
`simulateJava` needs desktop-native artifacts (`hal-cpp`, `wpimath-cpp`,
`ntcore-cpp`, `cscore-cpp`, `opencv-cpp`, `wpinet-cpp`, `wpiutil-cpp`,
`apriltag-cpp` for `linuxx86-64`) that a plain `build` does **not** fetch —
these must also be pre-warmed in the image, not just the `build`-time
dependencies (see §6). A second snag: GradleRIO's `simulateJavaRelease` exec
task needs `wpi.java.configureExecutableTasks(jar)` explicitly called or it
fails with "No main class specified and classpath is not an executable jar"
even though the jar's manifest is correct — easy to miss when hand-authoring
a `build.gradle` from scratch (found by comparing against a real current
team's public repo).

## 5. HALSimWS reachable from outside the container

**Result: SUCCESS.**

With `simulateJavaRelease` running inside the container and port 3300 mapped
to the host (`-p 3300:3300`), ran `infra/wpilib-spike/host-scripts/check_halsimws.js`
from the host (plain Node `ws` client, bypassing the host's own proxy for
localhost):
```
Connecting to ws://localhost:3300/wpilibws ...
WebSocket OPEN (handshake succeeded).
--- RESULT after 15000ms ---
connected: true
messages received: 1252
sample messages:
  {"data":{"<init":false},"device":"0","type":"AI"}
  {"data":{"<avg_bits":7},"device":"0","type":"AI"}
  {"data":{"<oversample_bits":0},"device":"0","type":"AI"}
  {"data":{">voltage":0.0},"device":"0","type":"AI"}
  {"data":{"<accum_init":false},"device":"0","type":"AI"}
```
1252 JSON text-frame messages in 15 seconds, exactly matching the documented
schema (`type`/`device`/`data`) from allwpilib's `hardware_ws_core` docs. This
confirms the full chain: container → HALSimWS → mapped port → plain
WebSocket client outside the container, unauthenticated and framework-free,
which is exactly what a lightweight in-page telemetry panel (per
`wpilib-embed.md` §5's `<WpilibWorkbench/>` design) would connect to.

## 6. Cold first-build timing

**Result: measured, supports the design doc's cache-warming recommendation.**

Because of the version-drift detour in §4, these numbers come from several
distinct fresh-download events rather than one single uninterrupted
stopwatch run; each individual number is a real, directly-observed
first-time download, but treat the total as an informed estimate, not a lab-
grade benchmark:

| Step | Time | What was fresh |
|---|---|---|
| Container image build (§1) | 9m 39s | apt packages, code-server binary, 4 Open VSX extensions |
| `./gradlew build`, GradleRIO 2025.3.2, Gradle 8.9, JDK 17 | 2m 21s | Gradle 8.9 distribution + all roboRIO/plugin artifacts |
| `./gradlew build`, retargeted to GradleRIO 2026.2.1 | 1m 59s | 2026.2.1-specific plugin/roboRIO artifacts (Gradle 8.9 reused) |
| `./gradlew simulateJava` first attempt | ~1m 25s | desktop-native artifacts (hal-cpp, wpimath-cpp, ntcore-cpp, cscore-cpp, opencv, wpinet-cpp, wpiutil-cpp, apriltag-cpp for linuxx86-64) — this attempt itself failed on an unrelated config mistake, but the downloads completed |
| `./gradlew simulateJava` after cache warm | seconds | fully cached — this is the "warmed cache" experience students should get |

**Total, a genuinely cold student machine going from nothing to a running
headless simulation on the 2026.2.1 toolchain: roughly 5-6 minutes** (build +
simulateJava's extra native downloads), on top of whatever time it takes to
pull/start the (pre-built) container image itself. This is a real,
noticeable wait if it happens live in front of a class, and directly
confirms the design doc's §6.2 recommendation to pre-warm the Gradle/Maven
dependency cache (including the desktop-native/simulation artifacts, not
just the roboRIO build artifacts) into the production image at build time.

---

## Verdict: **VIABLE, WITH ONE SIGNIFICANT CAVEAT THAT CHANGES THE IMPLEMENTATION PLAN**

**The core architecture works.** Every mechanism the design doc depended on
is now directly confirmed, not just verified-on-paper:
- code-server runs the real WPILib/Java VS Code extensions from Open VSX,
  Java-only, with no C++ extension entanglement.
- The riskiest single unknown — whether the WPILib extension's webview-based
  "Create a new project" wizard renders and functions correctly inside
  `code-server` rather than desktop VS Code — is **confirmed working**,
  once Workspace Trust is disabled in the image defaults.
- A current (2026.2.1) WPILib Java project builds cleanly on JDK 17 and runs
  a fully headless simulation via HALSimWS, reachable as a plain WebSocket
  from outside the container, emitting real device-state JSON at the
  documented port (3300) and path (`/wpilibws`) — exactly the mechanism
  `<WpilibWorkbench/>`'s telemetry panel needs.

**But the caveat is load-bearing, not cosmetic:** the WPILib VS Code
extension as published on Open VSX (`wpilibsuite.vscode-wpilib@2021.3.1`) is
badly out of date, and the projects it generates are **permanently
unbuildable today** (crashes on JDK 17 via an old Gradle wrapper; and even
after working around that, hits a since-deleted upstream Maven artifact).
This means:

1. **Do not rely on the extension's project-creation wizard to produce the
   actual lesson template projects for the curriculum.** Use it only as a
   convenience/demo for students who want to scaffold an extra project
   during free exploration — not as the source of the 5 official lesson
   templates.
2. **Source the 5 lesson templates from a current, independently-verified
   `build.gradle`/vendordeps baseline** (current GradleRIO — 2026.2.1 —
   pinned, JDK 17, no dependency on what the extension would generate),
   built and simulated exactly like this spike's hand-authored project. This
   was already `wpilib-embed.md` §6.2's plan ("bake in the 5 lesson template
   projects... clone them from a pinned repo/tag") — this spike shows it is
   now a **hard requirement**, not a nice-to-have.
3. **Bake `"security.workspace.trust.enabled": false` into the image's
   default `code-server` user settings** — without it, most WPILib commands
   silently vanish from the Command Palette with no error message, which
   would be a very confusing failure mode to hit live in front of a class.
4. **Pre-warm both the `build` and `simulateJava` dependency sets** in the
   production image (roboRIO artifacts AND desktop-native/simulation
   artifacts) — confirmed as two distinct download sets, both needed for
   the "zero to running sim" promise in `wpilib-embed.md` §6.2 to hold.
5. Minor/cosmetic: watch for transient network flakiness to
   `plugins-artifacts.gradle.org` from this network (one handshake failure
   observed, succeeded on retry) — worth a retry/timeout margin in whatever
   pre-warms the production image, not a blocking concern.

None of this invalidates the recommended architecture in `wpilib-embed.md`
§5 — every piece of the runtime mechanism (code-server, Java-only
extensions, webview wizard, headless HALSimWS, external WebSocket
reachability) is now confirmed working end-to-end on the current
(2026.2.1) WPILib release. The one correction is to the **implementation
plan**, not the **architecture**: treat the WPILib extension purely as an
editor/tooling convenience, and get the actual template projects from a
verified-current source, exactly as the mentor's IntelliJ-IDEA comparison
suggested. Proceed to build the orchestrator/container-fleet system on this
basis.
