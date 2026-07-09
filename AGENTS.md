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

All phases complete and merged to `main`: Phase 1 design docs, Phase 2 scaffold, Phase 3
(5 lesson pages, AI assistant, WPILib container-embed system), the Day-0 spike, the public/
Vercel deployment pivot (BYOK assistant + VPS-hosted orchestrator), and the TalonFX-only
curriculum correction. `npm run build` and `tsc --noEmit` pass clean on the full tree.

Remaining before a live class (not code — operational): provision the mentor's VPS, set
`ORCH_API_KEY`/`WPILIB_ORCHESTRATOR_API_KEY` and point Vercel's env vars at it (see
`services/wpilib-orchestrator/README.md`'s pre-class checklist), and run one real dry run —
no multi-container load test has been run against a real VPS in this environment.
