# FRC WPILib Programming Tutorial

A five-lesson course site for teaching FRC (FIRST Robotics Competition) robot programming
with WPILib, built for live, mentor-led 2-3 hour classes. Each lesson pairs lecture
content with hands-on practice in a real, embedded WPILib development environment, plus
an AI teaching assistant students can ask for help without derailing the class.

**Status: all core pieces built and merged** — lesson content, the AI assistant, and the
WPILib container-embed system (production container image on Vercel Container Registry +
real `WpilibWorkbench`, provisioned on demand via Vercel Sandbox). See `ARCHITECTURE.md`
for the full technical design and `AGENTS.md` for how this project is being built (a team
of Claude agents coordinated against a shared plan).

The site is deployed **entirely on Vercel** — anyone with the URL can read the lesson
content, use the AI assistant (with their own Anthropic API key, see below), and use the
embedded WPILib dev environment. There is no separate mentor-run host: each student's
`code-server` session is an on-demand Vercel Sandbox microVM, booted from an image in
Vercel Container Registry (`infra/wpilib-container/`) — see `ARCHITECTURE.md` §4/§9.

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
- For the WPILib workbench: a Vercel project linked to this repo (`vercel link`) with
  Sandbox access, and the `wpilib-lesson` image pushed to that project's Container
  Registry — Docker (with `buildx`) is only needed to *build and push* that image, not to
  run it; see `infra/wpilib-container/Dockerfile` and `ARCHITECTURE.md` §4/§9.
- Nothing required for the AI assistant by default — each student supplies their own
  Anthropic API key from the browser (bring-your-own-key, `ARCHITECTURE.md` §5). Set
  `ANTHROPIC_API_KEY` in `.env.local` only if you want a shared fallback key for local use.

## Running it locally

```
npm install
vercel link          # one-time: links this repo to your Vercel project
vercel env pull .env.local   # pulls VERCEL_OIDC_TOKEN (Sandbox auth) + other project env vars
npm run dev
```

The WPILib workbench needs a real Sandbox-enabled Vercel project even for local dev (there
is no local-only fallback runner) — see `.env.local.example` for the rest of the optional
env vars (Sandbox image/timeout/vCPUs, the AI assistant's local fallback key).

## Deploying

- **Next.js app → Vercel.** Standard Vercel deploy (`vercel` CLI or the GitHub integration).
  `ANTHROPIC_API_KEY` is optional there (BYOK is the default, see `ARCHITECTURE.md` §5).
- **WPILib dev environment → Vercel Sandbox + Vercel Container Registry**, part of the same
  deployment — no second host. Push `infra/wpilib-container`'s image to your project's VCR
  (see that Dockerfile's header comment for the exact command) before class; `Sandbox`
  authenticates automatically once deployed on Vercel. See `ARCHITECTURE.md` §4/§9 for the
  concurrency/plan-limits caveat before relying on this for a live class.
