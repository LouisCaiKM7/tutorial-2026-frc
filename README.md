# FRC WPILib Programming Tutorial

A five-lesson course site for teaching FRC (FIRST Robotics Competition) robot programming
with WPILib, built for live, mentor-led 2-3 hour classes. Each lesson pairs lecture
content with hands-on practice in a real, embedded WPILib development environment, plus
an AI teaching assistant students can ask for help without derailing the class.

**Status: all core pieces built and merged** — lesson content, the AI assistant, and the
WPILib container-embed system (orchestrator + production container image + real
`WpilibWorkbench`). See `ARCHITECTURE.md` for the full technical design and `AGENTS.md` for
how this project is being built (a team of Claude agents coordinated against a shared plan).

The site is deployed **publicly on Vercel** — anyone with the URL can read the lesson
content and use the AI assistant (with their own Anthropic API key, see below). The
embedded WPILib dev environment (per-student `code-server` containers) runs separately on
a VPS the mentor controls, since that piece can't run on Vercel's serverless platform.

## The five lessons

1. **General structure of WPILib code** — project anatomy, `TimedRobot` vs. command-based,
   subsystems/commands, deploying to simulator.
2. **Closed-loop control** — PID, velocity/position control, CTRE Motion Magic.
3. **IO structure & whole-robot programming** — IO/HAL abstraction, simulation-first
   multi-subsystem codebase design.
4. **Autonomous & path planning** — PathPlannerLib: authoring paths/autos, `AutoBuilder`,
   named commands, pathfinding.
5. **Vision & pose estimation** — Limelight targeting, `VisionIO`, fusing vision into pose
   estimation (PhotonVision noted as an open-source alternative).

Full lecture scripts, timed agendas, hands-on exercises, and verified reference links for
all five lessons are already written: `docs/drafts/lessons/lesson-{1..5}.md`.

## Design docs

| Doc | What it covers |
|---|---|
| `ARCHITECTURE.md` | The authoritative technical design — stack, routing, the WPILib in-browser IDE architecture, the AI assistant integration, component/data contracts |
| `AGENTS.md` | The agent team building this project, their roles, and the git workflow |
| `docs/drafts/` | Phase 1 design docs (source material `ARCHITECTURE.md` was synthesized from) and the curriculum content itself |

## Prerequisites

- Node.js LTS, npm
- For the WPILib workbench: Docker Desktop on whatever host runs the orchestrator (a VPS
  for the public deployment, or your own machine for local dev — see `ARCHITECTURE.md` §4/§9)
- Nothing required for the AI assistant by default — each student supplies their own
  Anthropic API key from the browser (bring-your-own-key, `ARCHITECTURE.md` §5). Set
  `ANTHROPIC_API_KEY` in `.env.local` only if you want a shared fallback key for local use.

## Running it locally

```
npm install
npm run dev
```

Copy `.env.local.example` to `.env.local` first if you want the AI assistant's local
fallback key or a non-default orchestrator URL.

## Deploying

- **Next.js app → Vercel.** Standard Vercel deploy (`vercel` CLI or the GitHub integration).
  Set `NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL` in the Vercel project's env vars to point at
  your orchestrator (below); `ANTHROPIC_API_KEY` is optional there too.
- **WPILib orchestrator + containers → your own VPS**, not Vercel — it holds persistent
  Docker containers, which Vercel's serverless platform can't run. See
  `services/wpilib-orchestrator/README.md` for setup, sizing (built for 10+ concurrent
  students), and reverse-proxy/TLS notes.
