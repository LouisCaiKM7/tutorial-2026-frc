# FRC WPILib Programming Tutorial

A five-lesson course site for teaching FRC (FIRST Robotics Competition) robot programming
with WPILib, built for live, mentor-led 2-3 hour classes. Each lesson pairs lecture
content with hands-on practice in a real, embedded WPILib development environment, plus
an AI teaching assistant students can ask for help without derailing the class.

**Status: design phase complete, implementation starting.** See `ARCHITECTURE.md` for the
full technical design and `AGENTS.md` for how this project is being built (a team of
Claude agents coordinated against a shared plan). There is no runnable app yet — that's
the next phase.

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

## Prerequisites (once the app exists)

- Node.js LTS, npm
- Docker Desktop — required for the embedded WPILib dev environment (per-student
  `code-server` containers; see `ARCHITECTURE.md` §4)
- An `ANTHROPIC_API_KEY` for the AI teaching assistant (`.env.local`, never committed)

## Running it

Not yet available — tracked as the next build phase (Next.js scaffold). This section will
be filled in with real `npm install`/`npm run dev` instructions once that lands.
