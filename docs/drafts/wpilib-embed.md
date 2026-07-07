# WPILib Environment Embedding — Design Document

Author: WPILib Environment Embedding Agent
Status: Draft for review
Scope: 5 lessons, Java-primary FRC curriculum, live 2-3 hour class, simulator-only (no physical robot)

## 1. Summary / Recommendation

**Primary approach: self-hosted, per-student `code-server` containers, Java-only, pre-baked with a warmed GradleRIO/Maven cache, running headless WPILib simulation with telemetry streamed to a lightweight in-page browser panel (not the desktop ImGui Sim GUI).**

**Fallback: local WPILib install**, used both as a pre-class-friction hedge (any student who already has it installed just uses it, pointed at the same lesson content) and as the whole-class contingency if the container infrastructure or classroom network fails on the day.

This is not what WPILib itself documents or officially supports — there is no "browser IDE" story in `docs.wpilib.org`. Everything here is inferred from (a) the extension's actual technical dependencies (verified directly from source, see §4), (b) how the Java VS Code tooling licensing differs from the C++ tooling licensing (verified, see §4), and (c) community precedent running WPILib-adjacent workflows in cloud dev environments. **Treat this as validated-on-paper, not validated-in-practice — the implementation plan opens with a one-day spike specifically to confirm it before building the rest.**

## 2. Options considered

### 2.1 Browser IDE via code-server (recommended)
Self-host `code-server` (or Theia) containers, one per student, pre-provisioned with JDK 17, WPILib's VS Code extension, warmed GradleRIO cache, and the 5 lesson templates. Embedded via iframe.

### 2.2 Local WPILib install + site-as-guide (fallback)
Students run the real WPILib all-in-one installer before class. The website only hosts instructions, copy-pasteable snippets, and (optionally) a `vscode://` deep link to open a local folder. No in-browser execution.

### 2.3 Cloud dev environments (GitHub Codespaces / Gitpod)
Prebuilt devcontainer image with the WPILib toolchain, opened via `github.dev`/Codespaces UI, iframe-embedded or new-tab.

### 2.4 WPILib's own simulation web tooling
Investigated whether WPILib ships anything browser-native for simulation. It does not ship a browser IDE. It **does** ship a headless-friendly simulation HAL with an official WebSockets extension (`HALSimWS`, `wpi.sim.addWebsocketsServer()`), originally built to feed the Synthesis physics simulator, which is also what the community "FRC Web Components" dashboard project and AdvantageScope's live-connect mode use. This is not a competing option to 2.1-2.3 — it's the mechanism the recommended architecture uses for the simulation/telemetry half of the problem, decoupled from the desktop ImGui Sim GUI.

## 3. Tradeoffs table

| Criterion | 2.1 code-server (self-hosted) | 2.2 Local install | 2.3 Codespaces/Gitpod | 2.4 (n/a — feeds into 2.1) |
|---|---|---|---|---|
| Setup friction, day-of-class | Low — student clicks a link, container is already warm | High — 2-2.3 GB installer, admin rights, AV/firewall issues, must be done before class | Medium-High — needs a GitHub account, and GitHub now requires a payment method on file to unlock even free/student usage budgets (real blocker for minors without a card) | — |
| Fidelity to real WPILib desktop experience | High for editing/build/Java-sim; **no desktop Sim GUI (ImGui) fidelity** — telemetry only | Highest — exactly what teams use for competition | High — genuine MS-operated VS Code Web, same extension marketplace as desktop | — |
| Offline/network reliance during class | Only needs classroom LAN if self-hosted on a machine physically in the room; zero WAN dependency in that deployment | Zero, once installed | Fully dependent on internet to GitHub's cloud, for the whole session | — |
| Cost | Server/VM to run N containers for the class (modest, hours not months) | $0 | Free tier ~60-120 core-hrs/mo/account (fine for one class), but Enterprise/org billing setup is nontrivial | — |
| Engineering effort | Medium-high: container image, per-session orchestrator, auth handoff, `<WpilibWorkbench/>` contract | Low: mostly docs/content work | Medium: devcontainer image + Codespaces/Gitpod config, but no need to build session orchestration ourselves | — |
| Known compatibility landmines | Java extensions are unrestricted; C++ extension is not (see §4) — mitigated by going Java-only | None (it's the real thing) | None — Codespaces IS Microsoft's own VS Code Web, so the C++ license issue never triggers | Desktop Sim GUI needs a display; headless+websocket path avoids this entirely |

## 4. What I verified (not assumed)

- **`vscode-wpilib` is an ordinary VSIX extension, not a fork of VS Code.** WPILib's offline installer bundles a *separate copy of stock Microsoft VS Code* purely for install isolation (so it doesn't collide with a student's existing VS Code settings) — not because the extension needs a special build. WPILib's own maintainers are on record (allwpilib Discussion #7898, "WPILib on Cursor," Apr 2025) re-litigating whether they even need to keep bundling a dedicated VS Code, since the extension already installs into any compatible build. The extension is also already published on Open VSX (`open-vsx.org/extension/wpilibsuite/vscode-wpilib`), which is the registry `code-server`/Theia use.
- **I pulled `vscode-wpilib/package.json` directly from GitHub** (`wpilibsuite/vscode-wpilib`, via `gh api`) and confirmed it declares **no `extensionDependencies`/`extensionPack` entry** forcing the Microsoft C/C++ extension. The one `cpptools` reference in the file is an **npm build-time library dependency** (parses `c_cpp_properties.json`), not a VS Code activation dependency. So the extension does not hard-require the C++ extension to run a Java-only project.
- **The Microsoft C/C++ extension (`ms-vscode.cpptools`) has a hard, enforced runtime license check** that refuses to run outside official Microsoft products — confirmed via Microsoft's own marketplace license, an April-2025 enforcement change widely covered (Hacker News, Windows Forum), and direct discussion in `coder/code-server` and `eclipse-theia/theia` communities. This is real and would kill a C++ track on `code-server`.
- **This does not apply to the Java track.** `redhat.java` (language server), `vscjava.vscode-java-debug`, and `vscjava.vscode-gradle` are all published on Open VSX with no equivalent lockdown reported. Since this course is Java-primary, the one confirmed landmine for option 2.1 is avoidable by simply not offering C++.
- **GradleRIO caches WPILib/vendor Maven artifacts locally** (`~/wpilib/<year>/maven` per WPILib's own docs), and the official offline installer's whole purpose for bundling this cache is to avoid a slow, network-dependent first build. This is directly reusable: pre-populate that same cache path inside our container image at build time, so no student ever waits on a first-build download mid-class.
- **The Sim GUI is a native ImGui desktop app** — it needs a display, and there is no browser build of it. But WPILib's simulation HAL supports running fully headless with `HALSimWS` (`wpi.sim.addWebsocketsServer()`) streaming robot/NetworkTables state over a plain WebSocket. This is the same hook the Synthesis simulator, AdvantageScope's live mode, and the community FRC Web Components dashboard all use — it's the intended integration point for non-desktop consumers, not a hack.
- **GitHub Codespaces has real classroom-adoption precedent** (multiple Chief Delphi threads 2021-2025, a detailed blog writeup by Evan Pratten) using a prebuilt devcontainer image specifically to avoid Codespaces trying to build a Dockerfile live (which is reported to crash/time out given WPILib's size). But GitHub now requires a payment method on file to raise the $0 default budget that blocks Codespaces usage, even for accounts within their free/student allowance — a real friction point for a room of students, especially minors, on the day of class.
- **WPILib offline installer is ~2-2.3 GB** (2024.x, per-OS), containing JDK, Gradle, C++ toolchain, VS Code, and docs. Our container image should be noticeably smaller since it drops the desktop VS Code shell (code-server replaces it) and the C++ toolchain (Java-only).

## 5. Recommended architecture

```
Student browser
   └─ Next.js lesson page
        └─ <WpilibWorkbench lessonId sessionId mode /> (iframe)
               └─ https://workbench.<site>/session/<id>/  ──►  reverse proxy
                                                                    └─ per-student container:
                                                                         - code-server
                                                                         - JDK 17
                                                                         - warmed ~/wpilib/<year>/maven cache
                                                                         - extensions: wpilibsuite.vscode-wpilib,
                                                                           redhat.java, vscjava.vscode-java-debug,
                                                                           vscjava.vscode-gradle  (all from Open VSX)
                                                                         - lesson N template project, pre-opened
                                                                         - headless HAL sim + HALSimWS enabled
        └─ telemetry/mechanism panel (small React widget, WS client) ◄── same container's HALSimWS port
```

Each student gets one long-lived container for the whole class (persists across lessons 1-5 so their code/workspace state carries forward); it is not recreated per lesson, only re-pointed at a new template/branch when a lesson advances.

### Why this shape
- Keeps the real WPILib extension, the real GradleRIO build, and real simulation execution — students are writing and running actual WPILib Java, not a simulacrum.
- Sidesteps the one confirmed licensing blocker by never touching the C++ toolchain.
- Avoids remoting a native ImGui window (fragile, needs Xvfb/noVNC, adds real latency) by using the officially-supported headless + WebSocket telemetry path instead — appropriate for a curriculum about PID/motion-magic/IO-layer logic, where console output and NT values are the primary feedback signal, not joystick-drag widgets.
- Self-hostable on a machine physically in the classroom on the LAN, which removes WAN reliability as a failure mode during the live session — a meaningfully different risk profile than Codespaces/Gitpod, which are wholly dependent on the internet connection to a third party's cloud for the entire 2-3 hours.

## 6. Implementation plan

1. **Day-0 spike (do this before committing further effort):** build a single `code-server` container by hand with JDK 17 + the four extensions above, sideloaded from Open VSX, and confirm end-to-end: create a WPILib Java template project (via the extension's project-creation command, run from the command palette inside code-server — its wizard is a VS Code webview, which *should* render fine in `code-server` but has not been confirmed), edit it, run `./gradlew simulateJava`, and confirm HALSimWS emits data reachable from a plain WebSocket client outside the container. This is the riskiest unverified link in the whole plan and should gate everything below.
2. **Container image:**
   - Base: a slim Linux image + JDK 17 + Gradle wrapper support.
   - Install `code-server`, configure it to pull extensions from Open VSX (its default registry already), pre-install the 4 extensions at build time so no install step happens per-session.
   - Pre-run a throwaway `gradlew build`/`simulateJava` against each of the 5 lesson templates at image-build time so `~/wpilib/<year>/maven` and the Gradle dependency cache are fully warmed and baked into the image layer — this is the single highest-leverage step for a fast in-class "zero to running sim."
   - Bake in the 5 lesson template projects (or clone them from a pinned repo/tag at container start — simpler to keep in sync, marginally slower start).
   - Default `build.gradle`/robot config for each template has "Deploy to RoboRIO" hidden/disabled and `HALSimWS` enabled by default — students should only ever see "Simulate."
3. **Orchestrator (small service, new work, not something to bolt onto Next.js):** given a `(studentId, lessonId)`, ensure a container is running for that student, return a routable URL + short-lived auth token, and expose a status channel (queued/starting/ready/error) over SSE/WebSocket for the parent page to observe, since the iframe's internal state isn't otherwise visible. Needs basic per-student filesystem/network isolation (standard container-per-tenant hygiene) since this runs arbitrary student Gradle builds.
4. **`<WpilibWorkbench />` contract** (for the Web Structure Design Agent to wire up):
   - Props: `lessonId: string`, `studentId: string` (or session id from auth), `mode: 'editor' | 'editor+sim'` (controls whether the telemetry panel renders alongside the iframe), `height`/layout props, `authToken?: string` (short-lived, backend-issued — do not let the iframe URL be a bare guessable session id).
   - Behavior/events the component must expose upward: `onStatusChange('queued'|'starting'|'ready'|'error')`, `onError(reason)` for orchestrator/quota failures, and a reconnect affordance for when a container is reclaimed after idle timeout (show "session expired, click to resume" rather than a dead iframe).
   - The component owns two connections: the iframe (`code-server` UI) and a separate lightweight WebSocket (to HALSimWS via the orchestrator's proxy) feeding the telemetry panel — these are not the same channel and the Web team should not assume the iframe alone is sufficient.
5. **Content work (this agent or a content-focused agent, not the Web Structure team):** the 5 lesson template projects themselves, and the in-lesson instructions calibrated to "click Simulate, watch this panel," not "open the desktop Sim GUI."

## 7. What the mentor must do before class

- Pre-pull/build the container image on whatever host will run the orchestrator (classroom-local machine strongly preferred over a cloud VM, to remove WAN dependency during class).
- Load-test with the actual expected student count (RAM/CPU per concurrent `code-server` + Gradle build session) — this has not been benchmarked here and should not be assumed to scale casually past a class-sized N.
- Have a printed/emailed fallback link to the real WPILib offline installer and the "local install" lesson-guide mode, for the whole class if infra fails, or per-student if someone already has WPILib installed and prefers it.
- Confirm classroom Wi-Fi/LAN can serve N students hitting one local machine simultaneously (this is a much lighter ask than N students hitting a cloud service, but still worth a dry run).
- If any student devices are locked-down school Chromebooks with no local admin rights, this architecture is actually the primary reason to prefer it over option 2.2 for those students specifically — the browser is the only thing required.

## 8. Known risks / limitations

1. **Nothing here is officially documented or WPILib-blessed.** It's assembled from verified individual facts (extension manifest, licensing terms, Maven cache path, HALSimWS), not a tested reference architecture. The Day-0 spike (§6.1) is not optional.
2. **No desktop Sim GUI fidelity.** Widgets that only exist in the ImGui Sim GUI (drag-a-joystick, certain physics/field visualizations) are unavailable; the curriculum's PID/motion-magic/IO-layer focus is well-served by NT-value/console telemetry, but this is a real fidelity gap versus "real" WPILib and should be named to the mentor, not discovered mid-class.
3. **GradleRIO/vendordep version drift.** The warmed Maven cache in the image is only valid for the exact WPILib/vendor library versions the lesson templates pin. Bumping WPILib versions requires rebuilding the image and re-warming the cache, or the "no first-build wait" guarantee silently breaks.
4. **Per-session container cost/ops burden** for a class-sized N is unbenchmarked here — needs a real load test before the live class, not an assumption.
5. **`code-server`'s Java-extension webview behavior is unconfirmed** for the specific WPILib "create project" wizard flow — package.json inspection shows no hard blocker, but VS Code webviews occasionally behave subtly differently under `code-server` than desktop VS Code (clipboard, file-picker dialogs). Covered by the Day-0 spike.
6. **Codespaces/Gitpod remain a reasonable secondary recommendation for asynchronous, between-lesson work** (not the live class) since they need no infrastructure we operate — worth documenting as an option for students who want to keep practicing at home between the 5 lessons, using the same lesson template repo.
