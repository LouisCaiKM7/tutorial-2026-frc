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

### Day-0 Spike Agent — `spike/wpilib-container-day0`
Validates the single riskiest assumption behind the WPILib-embed agent's recommendation
(does the WPILib extension's project wizard actually work inside `code-server`; is
`HALSimWS` reachable) before the orchestrator/container-fleet gets built. Gates the
WPILib-embed coding agent below. Output: `docs/drafts/day0-spike-results.md` +
`infra/wpilib-spike/`.

### General Coding Agent — `feat/scaffold` (not yet started)
Scaffolds the actual Next.js app per `ARCHITECTURE.md`: package setup, folder structure,
base layout/theme, shared UI primitives, the `WorkspaceSnapshot` store, and stub
`WpilibWorkbench`/`AiAssistantPanel` components matching the contracts in
`ARCHITECTURE.md` §4/§5 so the five lesson-coding agents and the two embed-implementation
agents have something real to build against. Everything downstream is blocked on this.

### Lesson Coding Agents ×5 — `feat/lesson-{1..5}` (not yet started)
One per lesson. Ports `docs/drafts/lessons/lesson-N.md` into `content/lessons/0N-.../`
(`lecture.mdx`, `practice.mdx`, `meta.ts` including `SectionAiContext` data), following
the shared MDX component set from the scaffold. Runs in parallel across all 5 once the
scaffold lands.

### WPILib Embed Coding Agent — `feat/wpilib-embed` (not yet started, blocked on Day-0 spike)
Builds the real orchestrator service (`services/wpilib-orchestrator/`), the container
image, and the real `WpilibWorkbench` implementation against `ARCHITECTURE.md` §4. Does
not start until the Day-0 spike returns viable/viable-with-caveats.

### AI Assistant Coding Agent — `feat/ai-assistant` (not yet started)
Builds the real `/api/assistant` route handler and `AiAssistantPanel` against
`ARCHITECTURE.md` §5, replacing the throwaway prototype in
`docs/drafts/ai-assistant-prototype/`.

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

See the project task list (or ask the main agent) for live status. As of the last
synthesis pass: all four Phase 1 design agents are done and merged to `main`; the Day-0
spike is running; Phase 2 (scaffold) and Phase 3 (per-feature coding agents) have not
started.
