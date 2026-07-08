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

  /**
   * How long (ms) a session may sit with no proxied traffic before its container
   * is stopped/removed to reclaim host resources.
   */
  idleTimeoutMs: int("ORCH_IDLE_TIMEOUT_MS", 20 * 60 * 1000),
  /** How often (ms) the idle sweeper runs. */
  sweepIntervalMs: int("ORCH_SWEEP_INTERVAL_MS", 60 * 1000),
  /** Issued-token lifetime (ms). A token past this age can't open a new proxy. */
  tokenTtlMs: int("ORCH_TOKEN_TTL_MS", 8 * 60 * 60 * 1000),

  /** Max concurrent running containers; further requests are queued. */
  maxContainers: int("ORCH_MAX_CONTAINERS", 30),
  /** Max ms to wait for code-server to answer on 8080 before -> "error". */
  readyTimeoutMs: int("ORCH_READY_TIMEOUT_MS", 90 * 1000),
  /** Poll interval (ms) while waiting for code-server readiness. */
  readyPollMs: int("ORCH_READY_POLL_MS", 1000),

  /**
   * Optional shared secret required on POST /api/session (the token-issuing
   * endpoint). The Next.js server sends it as `x-orch-key`. Empty = open, which
   * is acceptable only on a trusted classroom LAN.
   */
  apiKey: str("ORCH_API_KEY", ""),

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
