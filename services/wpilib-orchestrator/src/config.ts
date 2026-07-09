/**
 * Orchestrator configuration, all overridable via environment variables so the
 * mentor can tune it per classroom without editing code.
 */

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function str(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? fallback : raw;
}

export const config = {
  /** Port the orchestrator listens on (HTTP + WS upgrades). */
  port: int("ORCH_PORT", 9800),
  /** Host/IP the orchestrator binds to. 0.0.0.0 so classroom laptops can reach it. */
  host: str("ORCH_HOST", "0.0.0.0"),

  /** Docker image to run per student session (built from infra/wpilib-container). */
  image: str("ORCH_IMAGE", "wpilib-lesson:latest"),
  /** `docker` executable (or full path). */
  dockerBin: str("ORCH_DOCKER_BIN", "docker"),

  /** code-server port inside the container. */
  containerHttpPort: int("ORCH_CONTAINER_HTTP_PORT", 8080),
  /** HALSimWS port inside the container. */
  containerSimPort: int("ORCH_CONTAINER_SIM_PORT", 3300),
  /** HALSimWS resource path inside the container. */
  simWsPath: str("ORCH_SIM_WS_PATH", "/wpilibws"),
  /** noVNC (Sim GUI) port inside the container. */
  containerVncPort: int("ORCH_CONTAINER_VNC_PORT", 6080),

  /**
   * How long (ms) a session may sit with no proxied traffic before its container
   * is stopped/removed to reclaim host resources. Tuned for a class-sized fleet on
   * one VPS (15 min): reclaims a student who wandered off without yanking one who's
   * mid-thought. Lower it if the VPS is tight and slots are contended.
   */
  idleTimeoutMs: int("ORCH_IDLE_TIMEOUT_MS", 15 * 60 * 1000),
  /** How often (ms) the idle sweeper runs. */
  sweepIntervalMs: int("ORCH_SWEEP_INTERVAL_MS", 60 * 1000),
  /** Issued-token lifetime (ms). A token past this age can't open a new proxy. */
  tokenTtlMs: int("ORCH_TOKEN_TTL_MS", 8 * 60 * 60 * 1000),

  /**
   * Max concurrent running containers; further requests are QUEUED (status stays
   * "queued", the sweeper promotes them as slots free). Default 16 targets the
   * expected ~10-15 concurrent students with a little headroom — but the real
   * ceiling is the VPS's RAM (see README "VPS sizing"). Raise/lower to fit.
   */
  maxContainers: int("ORCH_MAX_CONTAINERS", 16),

  /**
   * Per-container resource limits passed to `docker run` so one runaway Gradle
   * build/sim can't starve the other students on a shared VPS. Empty = no limit.
   * Defaults sized for a peak build/sim JVM (~1.5-2 GB, bursty ~1 vCPU).
   */
  containerMemory: str("ORCH_CONTAINER_MEMORY", "2g"),
  containerCpus: str("ORCH_CONTAINER_CPUS", "1.5"),
  /** Max ms to wait for code-server to answer on 8080 before -> "error". */
  readyTimeoutMs: int("ORCH_READY_TIMEOUT_MS", 90 * 1000),
  /** Poll interval (ms) while waiting for code-server readiness. */
  readyPollMs: int("ORCH_READY_POLL_MS", 1000),

  /**
   * Optional shared secret required on POST /api/session (the token-issuing
   * endpoint). The Next.js server sends it as `x-orch-key`. Empty = open, which
   * is acceptable only on a trusted classroom LAN — on a PUBLIC VPS, SET THIS so
   * only your Next.js server (app/api/workbench-session) can create sessions.
   */
  apiKey: str("ORCH_API_KEY", ""),

  /**
   * Allowed CORS origin for the control API (the browser calls status/events from
   * the Vercel origin). Default "*" (fine for token-in-URL, non-credentialed
   * requests); set to your exact Vercel origin to lock it down.
   */
  allowedOrigin: str("ORCH_ALLOWED_ORIGIN", "*"),

  /**
   * Per-client rate limit on NEW session creation (POST /api/session), so a public
   * URL can't be used to spin up unlimited containers on the mentor's VPS. Counted
   * per source IP (honouring X-Forwarded-For from a trusted front proxy).
   */
  sessionRateMax: int("ORCH_SESSION_RATE_MAX", 10),
  sessionRateWindowMs: int("ORCH_SESSION_RATE_WINDOW_MS", 60 * 1000),

  /**
   * If true, trust the left-most X-Forwarded-For entry for the client IP. Enable
   * when the orchestrator sits behind a reverse proxy (Caddy/nginx) — which is the
   * recommended TLS setup on a VPS.
   */
  trustProxy: str("ORCH_TRUST_PROXY", "true") !== "false",

  /** Extra host->container env passed to every container (e.g. a build proxy). */
  containerEnv: (() => {
    const out: Record<string, string> = {};
    const raw = process.env.ORCH_CONTAINER_ENV; // "K1=V1,K2=V2"
    if (raw) {
      for (const pair of raw.split(",")) {
        const idx = pair.indexOf("=");
        if (idx > 0) out[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
      }
    }
    return out;
  })(),
} as const;

export type Config = typeof config;
