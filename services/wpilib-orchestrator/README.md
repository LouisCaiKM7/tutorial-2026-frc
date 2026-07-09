# wpilib-orchestrator

Standalone Node/TypeScript service that gives each student a real WPILib IDE in the browser.
It is **not** part of the Next.js app's build (own `package.json`, own process) — see
`ARCHITECTURE.md` §4/§8.

Responsibilities:

- Issues short-lived, opaque **session tokens** (never a bare guessable `studentId`).
- Maps `(studentId, lessonId)` -> one running **`code-server` container** (the
  [`wpilib-lesson`](../../infra/wpilib-container) image), starting/stopping it via the
  `docker` CLI.
- **Reverse-proxies** three independent channels per the `WpilibWorkbenchProps` contract:
  the code-server UI (HTTP + its own websockets), a **separate** HALSimWS telemetry
  WebSocket (`/halsim/:token` -> container `:3300/wpilibws`), and a **separate** noVNC
  Sim GUI channel (`/vnc/:token` -> container `:6080`, HTTP static assets + a websocket).
- Drives a **`queued -> starting -> ready -> error`** lifecycle, exposed over SSE.
- **Reclaims idle containers** after an inactivity timeout so one host doesn't run out of RAM.
- Treats every request as coming from an **untrusted public client**: optional API key on token
  issuance, per-IP rate limiting on container starts, and a global concurrency cap.

## Prerequisites

- Node.js >= 20 (built output runs on any 20+; `npm run dev` uses `--experimental-strip-types`).
- Docker running, with the lesson image built: `docker build -t wpilib-lesson:latest infra/wpilib-container`
  (see [`infra/wpilib-container/README.md`](../../infra/wpilib-container/README.md)).

## Run

```bash
cd services/wpilib-orchestrator
npm install
npm run build && npm start      # production
# or: npm run dev                # watch mode, runs TypeScript directly
```

On start it preflights Docker + the image, cleans up any leftover managed containers, listens
on `ORCH_PORT` (default 9800), and sweeps for idle sessions every minute.

## Configuration (environment variables)

| Var | Default | Meaning |
|---|---|---|
| `ORCH_PORT` | `9800` | Listen port (HTTP + WS upgrades). |
| `ORCH_HOST` | `0.0.0.0` | Bind address. |
| `ORCH_IMAGE` | `wpilib-lesson:latest` | Container image to run per session. |
| `ORCH_DOCKER_BIN` | `docker` | Docker CLI path. |
| `ORCH_MAX_CONTAINERS` | `16` | Global concurrency cap (targets ~10-15 students + headroom); excess sessions stay `queued`. |
| `ORCH_CONTAINER_MEMORY` | `2g` | Per-container memory limit (`docker run --memory`). Empty = no limit. |
| `ORCH_CONTAINER_CPUS` | `1.5` | Per-container CPU limit (`docker run --cpus`). Empty = no limit. |
| `ORCH_IDLE_TIMEOUT_MS` | `900000` (15 min) | Idle time before a container is reclaimed. |
| `ORCH_READY_TIMEOUT_MS` | `90000` | Max wait for code-server to answer before `error`. |
| `ORCH_TOKEN_TTL_MS` | `28800000` (8 h) | Token lifetime. |
| `ORCH_API_KEY` | *(empty)* | If set, `POST /api/session` requires header `x-orch-key`. **Set this on a public VPS.** |
| `ORCH_ALLOWED_ORIGIN` | `*` | CORS origin for the control API. Set to your exact Vercel origin to lock down. |
| `ORCH_SESSION_RATE_MAX` | `10` | Max new sessions per IP per window. |
| `ORCH_SESSION_RATE_WINDOW_MS` | `60000` | Rate-limit window. |
| `ORCH_TRUST_PROXY` | `true` | Trust `X-Forwarded-For` for the client IP (set behind Caddy/nginx). |
| `ORCH_CONTAINER_ENV` | *(empty)* | Extra `K=V,K=V` env passed into every container. |
| `ORCH_CONTAINER_VNC_PORT` | `6080` | noVNC (Sim GUI) port inside the container. |

## HTTP API

- `POST /api/session` — body `{ studentId, lessonId }` -> `{ authToken, status, iframeUrl,
  halsimwsPath, statusUrl, eventsUrl }`. Requires `x-orch-key` if `ORCH_API_KEY` is set;
  per-IP rate limited (`429` when exceeded).
- `GET /api/session/:token/status` -> `{ status, errorReason?, lessonId, studentId }`.
- `GET /api/session/:token/events` -> `text/event-stream` of status changes (component subscribes).
- `GET /api/health` -> `{ ok: true, image }`.
- `GET /s/:token` -> sets the session cookie and 302-redirects to the code-server UI (iframe src).
- `GET /vnc/:token(/path)?` -> noVNC Sim GUI proxy (container `:6080`), prefix stripped before
  forwarding so websockify's static file server sees the path it expects.
- WS `/halsim/:token` -> HALSimWS telemetry proxy. WS `/vnc/:token/websockify` -> noVNC's
  websocket tunnel. Any other WS upgrade -> code-server's own websockets (routed by the cookie).

> **Proxy design note.** code-server is served at the proxy **root** with the token carried in
> an `HttpOnly` cookie, which sidesteps code-server's finicky sub-path support. Consequence: one
> browser holds one active workbench container at a time (matches "one lesson open at a time").
> The HALSimWS token lives in the URL, so telemetry never depends on the cookie.
>
> Because the iframe is embedded **cross-site** (Vercel page -> orchestrator iframe), that
> cookie is sent as `Secure; SameSite=None; Partitioned` — which only works over **HTTPS**.
> This is another reason the VPS must be TLS-fronted; over plain HTTP the orchestrator falls
> back to `SameSite=Lax` (fine for same-site local/LAN dev only).

## Verified end-to-end

Confirmed live on this machine (Windows + Docker Desktop 29.1.2) against the built image:
`POST /api/session` -> `starting` -> `ready`; `/s/:token` set the cookie and code-server proxied
through; a `simulateJava` run in the managed container streamed **1252 HALSimWS frames** back
through `/halsim/:token` to an external WebSocket client.

## Deployment — public site (Vercel) + orchestrator on the mentor's VPS

This is the mentor's chosen model. The Next.js site + the AI route deploy to **Vercel**
(public). **The orchestrator and the Docker container fleet cannot run on Vercel** — it is
serverless (no Docker, no long-lived processes). So run the orchestrator on **a host the mentor
controls: their VPS**, with a public domain, and have the Vercel frontend reach it over the
public internet.

1. **On the VPS:** install Docker, build the `wpilib-lesson` image (first build warms ~gigabytes),
   `npm run build && npm start` the orchestrator (listens on `:9800`, plain HTTP).
2. **TLS via a reverse proxy** — the orchestrator does **not** terminate TLS itself. Put
   **Caddy** (easiest; automatic Let's Encrypt) or **nginx + certbot** in front:
   ```
   # Caddyfile
   workbench.yoursite.tld {
       reverse_proxy 127.0.0.1:9800   # Caddy proxies HTTP + WebSocket upgrades automatically
   }
   ```
   A Vercel site is HTTPS, and browsers **block** a secure page from loading an insecure
   (`http://`/`ws://`) iframe or WebSocket — so the orchestrator MUST be reachable as
   `https://workbench.yoursite.tld` (and `wss://` for HALSimWS, same host).
3. **CORS:** the browser calls the orchestrator's `status`/`events` endpoints from the Vercel
   origin. Set `ORCH_ALLOWED_ORIGIN=https://your-app.vercel.app` (or leave `*` if you accept an
   open control API). TLS is terminated by Caddy/nginx; keep `ORCH_TRUST_PROXY=true`.
4. **Lock down token issuance** (public URL = untrusted callers):
   - Set `ORCH_API_KEY` on the VPS.
   - On Vercel set `WPILIB_ORCHESTRATOR_INTERNAL_URL=https://workbench.yoursite.tld`,
     `WPILIB_ORCHESTRATOR_API_KEY=<same secret>`, and
     `NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL=https://workbench.yoursite.tld`.
   - The bundled same-origin route `app/api/workbench-session` issues tokens with the secret; the
     `WpilibWorkbench` component prefers it, so the browser never holds the key and can't call the
     orchestrator's `POST /api/session` directly.
5. **Cap the blast radius:** every session is a real container running arbitrary student Gradle
   builds. Keep `ORCH_MAX_CONTAINERS` within the VPS's RAM/CPU budget, keep the per-IP rate limit
   on, and consider your own auth in front of the token route. The VPS's capacity is the hard
   ceiling.

> Classroom-LAN variant (ARCHITECTURE.md §9's original assumption): the same binary also runs on
> a machine physically in the room; point `NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL` at its LAN IP. TLS
> is only mandatory when the *site* is served over HTTPS (which Vercel always is).

## VPS sizing (target: ~10-15 concurrent students on one host)

Each active session is a container running `code-server` **plus**, when the student clicks
Simulate/Build, a Gradle + WPILib JVM. Rough per-container budget (dependency cache is already
baked into the image, so there are no downloads at runtime):

| State | RAM | CPU |
|---|---|---|
| Editing only (code-server idle) | ~0.4-0.7 GB | near 0 |
| Peak build / `simulateJava` | ~1.5-2 GB | ~1 vCPU (bursty) |

Builds/sims are **staggered**, not simultaneous, so you size for "most editing, several building
at once," not "all 15 building at the exact same second." Practical targets:

| Concurrent students | Suggested VPS | `ORCH_MAX_CONTAINERS` |
|---|---|---|
| ~10 | 16 GB RAM / 6-8 vCPU | 12 |
| ~15 | 24-32 GB RAM / 8 vCPU | 16 (default) |
| 20+ | 32-48 GB RAM / 12+ vCPU | 24 |

The defaults (`ORCH_MAX_CONTAINERS=16`, `--memory 2g`, `--cpus 1.5`) fit a ~24-32 GB VPS for a
15-student class. The **cap is a hard guard**: at the limit new students get status `queued`
(the `WpilibWorkbench` shows "waiting for a free slot…") and are promoted automatically as the
idle sweeper (every 60 s) reclaims sessions idle > `ORCH_IDLE_TIMEOUT_MS` (15 min). On a tight
VPS, lower the idle timeout (faster slot recycling) before raising the cap (which risks OOM).

Set `ORCH_MAX_CONTAINERS` to roughly `usable_RAM_GB / 2` and keep the per-container `--memory`
limit on, so a single runaway Gradle build is killed rather than dragging the whole class down.
These are planning estimates from the per-container footprint, not a load test — do one dry run
at the real student count before class.

## Pre-class checklist

- [ ] Image pre-built and warm on the VPS (`docker images wpilib-lesson`).
- [ ] Orchestrator up; `https://workbench.yoursite.tld/api/health` returns `ok` over TLS.
- [ ] `ORCH_API_KEY` set; Vercel env vars point at the VPS; token route reachable.
- [ ] `ORCH_ALLOWED_ORIGIN` set to the Vercel origin (or intentionally `*`).
- [ ] One full dry run: open a lesson, wait for `ready`, run **WPILib: Simulate Robot Code**,
      see HALSimWS telemetry go live in the workbench panel.
- [ ] Load-tested at the real student count; `ORCH_MAX_CONTAINERS` set to fit the VPS.
- [ ] Local-install fallback (WPILib offline installer + in-page guide) on hand if infra fails.
