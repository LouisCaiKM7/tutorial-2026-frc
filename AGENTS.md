# Agents

This project is built by a team of Claude agents coordinated by one main agent, working
alongside the human mentor who owns the course and makes the calls the agents can't. This
file is the org chart, the git workflow every agent follows, and the running record of
who has done what — read it before spawning or resuming any agent on this project.

## Roles

### Main coordinating agent (no branch of its own)
Owns the task graph, spawns every other agent, reviews and merges their branches into
`main`, resolves conflicts/contradictions between specialist agents' output (see
`ARCHITECTURE.md` §4 for an example — reconciling the web-architecture draft's "no
backend" assumption against the WPILib-embed draft's container-fleet proposal was a
main-agent job, escalated to the mentor since it was a real product-scope fork), and is
the one that talks to the mentor. Writes/maintains the four root docs
(`README.md`, `ARCHITECTURE.md`, `AGENTS.md`, `CLAUDE.md`).

### Web Structure Design Agent — `feat/web-architecture` (done)
Owns the Next.js site architecture: stack choice, routing, component inventory, folder
structure, and the *integration contracts* (prop interfaces) that the WPILib-embed and
AI-assistant agents build against — not their internals. Output:
`docs/drafts/web-architecture.md`.

### WPILib Environment Embedding Agent — `feat/wpilib-embed-design` (done)
Research + design for how the WPILib dev environment gets into the browser. Verified
claims from source (extension manifests, licensing terms) rather than assuming, produced
a tradeoffs table across four real options, and flagged its own recommendation as
unproven pending a Day-0 spike — this is the standard to hold future research-phase
agents to. Output: `docs/drafts/wpilib-embed.md`.

### Course Coordinator Agent — `feat/curriculum-plan` (done)
Owns curriculum design end-to-end for all 5 lessons, and itself spawns 5 sub-agents (one
per lesson) to write the detailed timed lecture/practice content, then reviews all 5 for
template consistency before committing. On its first run this agent's process hit an API
session-limit error right before its final review+commit step; the main agent verified
the already-completed lesson content directly and committed in its place. The agent later
resumed on its own, completed its own review, and caught a real inconsistency (Lesson 1
used PWM motor control while Lesson 2 assumed CAN-based closed-loop APIs) which it fixed
in a follow-up commit — **lesson learned: verify a "failed" agent's actual file output
before redoing its work; the work product and the process's exit status are not the same
thing.** Output: `docs/drafts/curriculum-plan.md` + `docs/drafts/lessons/lesson-{1..5}.md`.

### AI Assistant / Chatbot Design Agent — `feat/ai-assistant-design` (done)
Pedagogy spec (hint-ladder, guardrails against solution-dumping), Claude Sonnet 5
integration (streaming, prompt caching, cost estimate), UI/UX spec, and the
`AiAssistantPanel`/`/api/assistant` integration contract. Output:
`docs/drafts/ai-assistant.md` + throwaway reference code in
`docs/drafts/ai-assistant-prototype/`.

### Day-0 Spike Agent — `spike/wpilib-container-day0` (done)
Validated the single riskiest assumption behind the WPILib-embed agent's recommendation
(does the WPILib extension's project wizard actually work inside `code-server`; is
`HALSimWS` reachable) before the orchestrator/container-fleet got built. Verdict: viable,
with one significant caveat — the Open VSX-published extension is stale (v2021.3.1) and
its generated projects are permanently unbuildable, so the 5 production lesson templates
had to be hand-authored against a current GradleRIO baseline instead of sourced from the
extension's wizard. Output: `docs/drafts/day0-spike-results.md` + `infra/wpilib-spike/`.

### General Coding Agent — `feat/scaffold` (done)
Scaffolded the Next.js app per `ARCHITECTURE.md`: package setup, folder structure, base
layout/theme, shared UI primitives, the `WorkspaceSnapshot` store, and stub
`WpilibWorkbench`/`AiAssistantPanel` components matching the contracts in
`ARCHITECTURE.md` §4/§5.

### Lesson Coding Agents ×5 — `feat/lesson-{1..5}` (done)
One per lesson. Ported `docs/drafts/lessons/lesson-N.md` into `content/lessons/0N-.../`
(`lecture.mdx`, `practice.mdx`, `meta.ts` including `SectionAiContext` data). Lesson 2's
agent caught the Lesson 1 (PWM) vs. Lesson 2 (assumed CAN) inconsistency on its own resumed
run (see Course Coordinator entry above).

### Lesson TalonFX-only rewrite Agents ×3 — `fix/lesson-{1,2,3}-talonfx-only` (done)
Follow-up correction after the mentor specified the curriculum must exclusively use CTRE
TalonFX (Phoenix 6), matching the team's actual code conventions — no PWM controllers, no
REV/SparkMax anywhere. Lessons 1-3 originally taught PWM (L1) and/or a parallel REV track
(L2, L3) for vendor-neutral pedagogy; each agent rewrote its lesson's `lecture.mdx`/
`practice.mdx`/`meta.ts`/diagrams to TalonFX-only, with Lesson 3 additionally aligned to
the exact AdvantageKit `@AutoLog` IO conventions used in the real container templates.
Lessons 4-5 already only used generic/CTRE-neutral content and needed no changes.

### WPILib Embed Coding Agent — `feat/wpilib-embed` (done)
Built the real orchestrator service (`services/wpilib-orchestrator/`), the production
container image (`infra/wpilib-container/`, 5 lesson templates in team 6941's TalonFX +
AdvantageKit house style, warmed Gradle/`simulateJava` caches), and the real
`WpilibWorkbench` implementation against `ARCHITECTURE.md` §4. Mid-task, the deployment
model changed (public Vercel site + orchestrator on the mentor's own VPS, not a classroom
LAN, sized for 10+ concurrent students) — the agent adjusted the orchestrator's auth/CORS/
rate-limiting and made the orchestrator URL configurable accordingly, and proactively
merged in the concurrently-developed AI-assistant BYOK branch to avoid a conflict.

### AI Assistant Coding Agent — `feat/ai-assistant` (done)
Built the real `/api/assistant` route handler and `AiAssistantPanel` against
`ARCHITECTURE.md` §5, replacing the throwaway prototype in
`docs/drafts/ai-assistant-prototype/`. Follow-up (`feat/ai-assistant-byok`, done by the
main agent directly): switched from a single mentor-paid `ANTHROPIC_API_KEY` to a
bring-your-own-key model once the site became a public Vercel deployment — each student
supplies their own key via the panel's settings, sent per-request, stored only in their
own browser; the server env var remains as an optional same-origin fallback.

### WPILib Sim GUI Agents ×2 — `feat/wpilib-simgui-vnc-{orchestrator,frontend}` (done)
Mentor asked to see the actual robot-simulation window (Field2d/mechanisms), not just the
raw HALSimWS telemetry feed the workbench originally showed. Split into two independent,
parallel agents against one shared URL contract (`/vnc/<token>/vnc_lite.html` HTTP,
`/vnc/<token>/websockify` WS) so neither had to wait on the other: the orchestrator agent
wired a third proxied channel (noVNC's HTTP+WS traffic to the container's port 6080) next
to the existing code-server/HALSimWS ones; the frontend agent added a tab bar
("Editor"/"Simulation") to `WpilibWorkbench.tsx`, embedding noVNC's chromeless client and
removing the old raw-text telemetry panel. Both iframes stay mounted once ready — only
visibility toggles — so tab switches don't force a VNC reconnect. The main agent separately
rebuilt `infra/wpilib-container/` (Xvfb + x11vnc + websockify baked in,
`wpi.sim.addGui()` enabled) and, in the process, found and fixed a real upstream gap:
AdvantageKit 26.0.2 doesn't publish a desktop debug-classified native zip, which broke
every student's default "Simulate Robot Code" click (`simulateJavaDebug`) regardless of
this feature — fixed by aliasing Debug → Release desktop natives in `build.gradle`.

### Vercel Sandbox Migration Agent — `feat/vercel-sandbox-migration` (done)
Replaced the mentor-run-VPS orchestrator + persistent Docker container fleet (previous
entry) with **Vercel Sandbox** — the WPILib dev environment now boots as an on-demand,
per-student Firecracker microVM straight from a Route Handler, from an image pushed to
**Vercel Container Registry (VCR)**, with no second host to provision. Concretely:
removed `services/wpilib-orchestrator/`; rewrote `app/api/workbench-session` to call
`@vercel/sandbox`'s `Sandbox.getOrCreate()` (persistent, resumable by
`wpilib-<studentId>-<lessonId>` name) instead of proxying to the old orchestrator;
rewrote `WpilibWorkbench.tsx` to consume the sandbox's own per-port public URLs directly
(`sandbox.domain(port)`) instead of an orchestrator-relative token/proxy scheme, dropping
`WpilibWorkbenchProps.authToken` (no longer meaningful — no orchestrator secret to keep
off the client); updated `ARCHITECTURE.md` §4/§8/§9/§10 and `.env.local.example`
accordingly.

Getting the image into VCR from this network turned into most of the actual work, and is
worth recording in full because the fix isn't obvious from the diff alone:
- Verified against live Vercel docs (not memory) that VCR rejects any single compressed
  image layer over 500 MB. The existing `infra/wpilib-container/Dockerfile`'s
  warmed-Gradle-cache layer was ~1.3 GB in one `RUN`. Fixed by restructuring into a
  multi-stage build (`base` → `builder` → `runtime`) with a new
  `late-scripts/partition-gradle-cache.sh` that bin-packs the cache into size-capped
  `COPY` layers, keyed off actual uncompressed size (a hard upper bound on compressed
  size, regardless of codec). Kept that script out of the `scripts/` dir that gets
  `COPY`'d before the expensive assemble+warm-cache `RUN` — otherwise editing it
  invalidates Docker's cache for that whole (network-bound, ~15-20 min) step.
- First attempt used an 8-bin, 400 MiB/bin split. It built and satisfied the 500 MB VCR
  limit, but pushes (`docker push`, `docker buildx build --output push=true`, and even
  `crane push` through the project's dedicated China-network proxy with HTTP/2 disabled)
  kept stalling or dropping mid-upload on the ~200-400 MB layers specifically — this
  network has real intermittent connection resets on long-lived large uploads (see
  CLAUDE.md's note on the flaky international proxy; it affects large HTTPS PUTs to
  Vercel too, not just Maven/Gradle traffic). Smaller, faster uploads survive that far
  more reliably than one that takes minutes, so the real fix was shrinking the cap, not
  finding a magic tool/flag: 32 bins at a 64 MiB cap. One single file (a 340 MB native
  `.so` a Gradle artifact transform produces as one opaque blob) couldn't be shrunk by
  directory-based bin-packing alone, so `partition-gradle-cache.sh` also byte-splits any
  oversized single file into fragments, and `entrypoint.sh` reassembles them (`cat`) at
  sandbox startup, before code-server/Gradle ever look for them — verified the
  reassembled file matches the original size exactly.
- With 64 MiB layers, `docker push` still needed roughly 10 retries (wrapped in a bounded
  per-attempt `timeout`, since a couple of attempts hung indefinitely rather than
  failing outright) before every layer landed, confirmed by untagging the image locally
  and doing a fresh `docker pull` from VCR afterward.

**Verified end-to-end against the real Vercel Sandbox SDK/VCR (not simulated, not
mocked):** created a live sandbox from the pushed `wpilib-lesson:latest` VCR image via
`Sandbox.create()`, ran `entrypoint.sh` detached the same way the route does, and
confirmed code-server actually answers — both an internal `curl` inside the sandbox and a
plain `fetch()` from outside it (simulating the browser) got a `302` redirect to
`./?folder=/home/coder/lessons/01-wpilib-structure`, code-server's normal response for a
pre-opened workspace. Sandbox created and cleanly stopped in ~35s total. See the commit
message on this branch for the full request/response detail.

Mid-task, also found and corrected a stale local `.vercel` project link
(`vercel link --yes` had silently created and linked a *new* Vercel project instead of
reusing the one already linked in this worktree) before it could push the wrong things —
caught by checking `.vercel/project.json` before and after, not by assuming the CLI's
default behavior was safe. Deleted the auto-generated `vercel.json` it had written to this
repo (wrong — it declared `wpilib-orchestrator` as a Vercel-deployed service, which
directly contradicts this migration) and re-linked to the correct pre-existing
`frc-wpilib-tutorial` project. Left the stray "tutorial" Vercel project itself for the
mentor to review/delete rather than deleting a cloud resource unasked.

## Git workflow (every agent follows this)

- One branch per agent per unit of work. Branch names: `(feat|fix|chore|refactor|spike)/short-description`.
- Commit messages start with the same prefix: `feat: ...`, `fix: ...`, `chore: ...`.
- Agents work in an isolated git worktree, commit their own branch, and **never merge to
  `main` or push themselves** — the main coordinating agent reviews and merges (`--no-ff`,
  so each specialist's contribution stays a visible node in the graph) after checking the
  work.
- Draft/design docs land under `docs/drafts/` to avoid file conflicts between parallel
  agents; the main agent synthesizes root-level docs (this file, `ARCHITECTURE.md`,
  `README.md`) by hand once enough drafts exist, rather than having agents write directly
  to shared root files.
- If an agent's *process* fails or hits a rate limit, check what it actually wrote to disk
  in its worktree before assuming the work is lost or redoing it — see the Course
  Coordinator Agent entry above for why.

## Current state

Phase 1 design docs, Phase 2 scaffold, Phase 3 (5 lesson pages, AI assistant, WPILib
container-embed system), the Day-0 spike, the public Vercel deployment pivot (BYOK
assistant), the TalonFX-only curriculum correction, and the Vercel Sandbox migration
(replacing the VPS orchestrator, see the agent entry above) are all merged/in progress on
`main`/`feat/vercel-sandbox-migration`. `npm run build` and `tsc --noEmit` pass clean on
the full tree.

Remaining before a live class (not code — operational): push a current `wpilib-lesson`
image to the mentor's Vercel project's Container Registry (see
`infra/wpilib-container/README.md`), confirm that project's Sandbox credentials/plan
limits cover the expected student count, and run one real dry run — no 10+-concurrent-
sandbox load test has been run in this environment, only a single manually-created
sandbox.
