/**
 * Session lifecycle + token store.
 *
 * A "session" is one (studentId, lessonId) pair mapped to one code-server
 * container. Lifecycle: queued -> starting -> ready -> error. Idle sessions are
 * reclaimed (container stopped) after config.idleTimeoutMs of no proxied traffic.
 *
 * The `token` is an opaque, unguessable handle the proxy uses to route traffic to
 * the right container — never the raw (studentId, lessonId).
 */

import { randomBytes } from "node:crypto";
import http from "node:http";
import { config } from "./config.js";
import { log } from "./logger.js";
import { getPorts, startContainer, stopContainer } from "./docker.js";

export type Status = "queued" | "starting" | "ready" | "error";

export interface Session {
  key: string;
  studentId: string;
  lessonId: string;
  token: string;
  tokenIssuedAt: number;
  status: Status;
  errorReason?: string;
  containerId?: string;
  containerName: string;
  httpPort?: number;
  simPort?: number;
  vncPort?: number;
  createdAt: number;
  lastActivity: number;
  /** SSE/status subscribers notified on every status change. */
  listeners: Set<(s: Session) => void>;
}

const byKey = new Map<string, Session>();
const byToken = new Map<string, Session>();

function sessionKey(studentId: string, lessonId: string): string {
  return `${studentId}::${lessonId}`;
}

function newToken(): string {
  return randomBytes(24).toString("hex");
}

function activeCount(): number {
  let n = 0;
  for (const s of byKey.values()) {
    if (s.status === "starting" || s.status === "ready") n++;
  }
  return n;
}

function setStatus(s: Session, status: Status, errorReason?: string): void {
  s.status = status;
  s.errorReason = errorReason;
  for (const fn of s.listeners) {
    try {
      fn(s);
    } catch {
      /* listener errors must not break provisioning */
    }
  }
  log.info("session status", { key: s.key, status, ...(errorReason ? { errorReason } : {}) });
}

/** Public view returned to API callers (no listeners / internal handles). */
export interface SessionView {
  token: string;
  status: Status;
  errorReason?: string;
  lessonId: string;
  studentId: string;
}

export function view(s: Session): SessionView {
  return {
    token: s.token,
    status: s.status,
    errorReason: s.errorReason,
    lessonId: s.lessonId,
    studentId: s.studentId,
  };
}

/**
 * Ensure a session exists for (studentId, lessonId). Returns immediately with the
 * current session; provisioning proceeds asynchronously and drives status changes.
 */
export function ensureSession(studentId: string, lessonId: string): Session {
  const key = sessionKey(studentId, lessonId);
  const existing = byKey.get(key);
  if (existing && existing.status !== "error") {
    existing.lastActivity = Date.now();
    return existing;
  }
  // Replace an errored session with a fresh one.
  if (existing) {
    byToken.delete(existing.token);
    byKey.delete(key);
  }

  const token = newToken();
  const now = Date.now();
  const s: Session = {
    key,
    studentId,
    lessonId,
    token,
    tokenIssuedAt: now,
    status: "queued",
    containerName: `wpilib_${token.slice(0, 12)}`,
    createdAt: now,
    lastActivity: now,
    listeners: new Set(),
  };
  byKey.set(key, s);
  byToken.set(token, s);

  void provision(s);
  return s;
}

async function provision(s: Session): Promise<void> {
  try {
    if (activeCount() >= config.maxContainers) {
      // Stay queued; the sweeper will promote it when capacity frees up.
      setStatus(s, "queued");
      return;
    }
    setStatus(s, "starting");
    const id = await startContainer({
      sessionKey: s.key,
      lessonId: s.lessonId,
      containerName: s.containerName,
    });
    s.containerId = id;
    const ports = await getPorts(id);
    s.httpPort = ports.httpPort;
    s.simPort = ports.simPort;
    s.vncPort = ports.vncPort;

    await waitForReady(ports.httpPort);
    s.lastActivity = Date.now();
    setStatus(s, "ready");
  } catch (err) {
    log.error("provision failed", { key: s.key, err: String(err) });
    if (s.containerId) await stopContainer(s.containerId).catch(() => {});
    setStatus(s, "error", err instanceof Error ? err.message : String(err));
  }
}

/** Poll code-server's HTTP port until it answers (any status) or we time out. */
function waitForReady(httpPort: number): Promise<void> {
  const deadline = Date.now() + config.readyTimeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.request(
        { host: "127.0.0.1", port: httpPort, path: "/", method: "GET", timeout: 4000 },
        (res) => {
          res.resume();
          resolve();
        },
      );
      req.on("error", retry);
      req.on("timeout", () => {
        req.destroy();
        retry();
      });
      req.end();
    };
    const retry = () => {
      if (Date.now() > deadline) {
        reject(new Error("code-server did not become ready before timeout"));
        return;
      }
      setTimeout(attempt, config.readyPollMs);
    };
    attempt();
  });
}

export function getByToken(token: string): Session | undefined {
  return byToken.get(token);
}

export function tokenExpired(s: Session): boolean {
  return Date.now() - s.tokenIssuedAt > config.tokenTtlMs;
}

/** Mark activity on a session (called by the proxy on every request/frame). */
export function touch(s: Session): void {
  s.lastActivity = Date.now();
}

export function subscribe(s: Session, fn: (s: Session) => void): () => void {
  s.listeners.add(fn);
  return () => s.listeners.delete(fn);
}

async function reclaim(s: Session): Promise<void> {
  log.info("reclaiming idle session", { key: s.key });
  if (s.containerId) await stopContainer(s.containerId).catch(() => {});
  byToken.delete(s.token);
  byKey.delete(s.key);
}

/** Periodic sweep: reclaim idle sessions and promote queued ones. */
export async function sweep(): Promise<void> {
  const now = Date.now();
  for (const s of [...byKey.values()]) {
    const idle = now - s.lastActivity;
    if ((s.status === "ready" || s.status === "starting") && idle > config.idleTimeoutMs) {
      await reclaim(s);
    } else if (s.status === "error" && idle > config.idleTimeoutMs) {
      byToken.delete(s.token);
      byKey.delete(s.key);
    }
  }
  // Promote queued sessions if capacity is now available.
  for (const s of byKey.values()) {
    if (s.status === "queued" && activeCount() < config.maxContainers) {
      void provision(s);
    }
  }
}

export function allSessions(): Session[] {
  return [...byKey.values()];
}
