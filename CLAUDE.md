# CLAUDE.md

Guidance for any Claude agent (main or sub-agent) working in this repository.

## What this repo is

A Next.js site teaching a 5-lesson FRC WPILib programming course, built by a coordinated
team of Claude agents. Read `README.md` for the project, `ARCHITECTURE.md` for the
authoritative technical design, and `AGENTS.md` for the agent org structure and git
workflow before doing any non-trivial work here.

## Before you touch anything

1. Check `AGENTS.md` — is there already an agent role for what you're about to do? If so,
   follow its branch name/scope. If you're spawning a new agent for new work, add its
   entry to `AGENTS.md` when done (or ask the main agent to).
2. Check `ARCHITECTURE.md` §10 (Open items) — some decisions are explicitly pending
   (e.g. the Day-0 spike gating the WPILib container build-out). Don't build past a gate
   that hasn't cleared.
3. `docs/drafts/` holds the Phase 1 design docs and all curriculum content
   (`docs/drafts/lessons/lesson-{1..5}.md`). These are real, reviewed source material —
   port from them, don't re-derive lesson content from scratch.

## Git conventions (non-negotiable)

- Branch names: `(feat|fix|chore|refactor|spike)/short-description`.
- Commit messages start with the matching prefix.
- Work in an isolated worktree/branch; do not merge to `main` or push — the main
  coordinating agent reviews and merges.
- Never force-push, never `--no-verify`, never rewrite already-merged history.

## Integration contracts — do not change without updating `ARCHITECTURE.md`

These are the seams between independently-built pieces. If you need to change one, update
`ARCHITECTURE.md` in the same change and flag it to the main agent — other agents build
against these shapes without reading each other's internals:

- `WpilibWorkbenchProps` (`ARCHITECTURE.md` §4)
- `WorkspaceSnapshot` (`ARCHITECTURE.md` §4)
- `AiAssistantPanelProps` and the `/api/assistant` request/response shape (`ARCHITECTURE.md` §5)
- `SectionAiContext` (`ARCHITECTURE.md` §5) — this is the one piece of data curriculum
  content (`content/lessons/*/meta.ts`) must supply for the AI assistant to work well;
  degrade gracefully, don't hard-fail, if it's missing for a given section.

## Known constraints of this environment

- Windows machine, PowerShell/Git Bash available. npm is configured to proxy through
  `http://127.0.0.1:15236` (already set in npm config — don't remove it). From inside a
  Docker container, that proxy is reachable at `http://host.docker.internal:15236`, not
  `127.0.0.1`.
- Docker Desktop is installed and working — required for the WPILib container-embed work.
- No CI, no cloud hosting configured — this is a local-first tool for a mentor's live
  classes and students' own laptops (see `ARCHITECTURE.md` §9 for the one exception: the
  WPILib orchestrator needs one shared host on the classroom LAN).

## When something an agent produced looks wrong or incomplete

Check what actually landed in that agent's worktree/branch before assuming the work needs
to be redone — a process-level failure (rate limit, session error) is not the same as the
work being lost. See the Course Coordinator Agent note in `AGENTS.md` for a concrete
example of this happening on this project.
