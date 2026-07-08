/**
 * HTTP server: the orchestrator's control API + the reverse proxy.
 *
 * Control API (JSON):
 *   POST /api/session               { studentId, lessonId } -> { authToken, status, ... }
 *   GET  /api/session/:token/status -> { status, errorReason?, lessonId }
 *   GET  /api/session/:token/events -> text/event-stream of status changes
 *   GET  /api/health                -> { ok: true }
 *
 * Everything else is handed to the reverse proxy (code-server UI at root via the
 * session cookie; HALSimWS via /halsim/:token on the WS upgrade path).
 */

import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { config } from "./config.js";
import { log } from "./logger.js";
import { handleProxyRequest, handleProxyUpgrade } from "./proxy.js";
import {
  ensureSession,
  getByToken,
  subscribe,
  view,
  type Session,
} from "./sessions.js";

function cors(res: ServerResponse): void {
  res.setHeader("access-control-allow-origin", config.allowedOrigin);
  if (config.allowedOrigin !== "*") res.setHeader("vary", "origin");
  res.setHeader("access-control-allow-headers", "content-type, x-orch-key");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
}

/** Client IP, honouring X-Forwarded-For from a trusted front proxy when enabled. */
function clientIp(req: IncomingMessage): string {
  if (config.trustProxy) {
    const xff = req.headers["x-forwarded-for"];
    const raw = Array.isArray(xff) ? xff[0] : xff;
    const first = raw?.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket.remoteAddress ?? "unknown";
}

/** Sliding-window per-IP rate limiter for new session creation. */
const sessionHits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - config.sessionRateWindowMs;
  const hits = (sessionHits.get(ip) ?? []).filter((t) => t > windowStart);
  hits.push(now);
  sessionHits.set(ip, hits);
  // Opportunistic cleanup so the map doesn't grow unbounded.
  if (sessionHits.size > 5000) {
    for (const [k, v] of sessionHits) {
      if (v.every((t) => t <= windowStart)) sessionHits.delete(k);
    }
  }
  return hits.length > config.sessionRateMax;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  cors(res);
  res.writeHead(status, { "content-type": "application/json" });
  res.end(payload);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > 64 * 1024) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;

  if (req.method === "OPTIONS" && path.startsWith("/api/")) {
    cors(res);
    res.writeHead(204);
    res.end();
    return true;
  }

  if (path === "/api/health") {
    json(res, 200, { ok: true, image: config.image });
    return true;
  }

  // POST /api/session — issue/reuse a session + short-lived token.
  if (path === "/api/session" && req.method === "POST") {
    if (config.apiKey && req.headers["x-orch-key"] !== config.apiKey) {
      json(res, 401, { error: "invalid or missing x-orch-key" });
      return true;
    }
    if (rateLimited(clientIp(req))) {
      log.warn("session create rate-limited", { ip: clientIp(req) });
      json(res, 429, { error: "too many session requests; slow down" });
      return true;
    }
    let parsed: { studentId?: string; lessonId?: string };
    try {
      parsed = JSON.parse((await readBody(req)) || "{}");
    } catch {
      json(res, 400, { error: "invalid JSON body" });
      return true;
    }
    const studentId = (parsed.studentId ?? "").trim();
    const lessonId = (parsed.lessonId ?? "").trim();
    if (!studentId || !lessonId) {
      json(res, 400, { error: "studentId and lessonId are required" });
      return true;
    }
    const s = ensureSession(studentId, lessonId);
    json(res, 200, {
      authToken: s.token,
      status: s.status,
      // Relative to the orchestrator's public base; the client prefixes its
      // configured orchestrator origin.
      iframeUrl: `/s/${s.token}`,
      halsimwsPath: `/halsim/${s.token}`,
      statusUrl: `/api/session/${s.token}/status`,
      eventsUrl: `/api/session/${s.token}/events`,
    });
    return true;
  }

  // GET /api/session/:token/(status|events)
  const m = path.match(/^\/api\/session\/([a-f0-9]{48})\/(status|events)$/);
  if (m && req.method === "GET") {
    const token = m[1];
    const s = getByToken(token);
    if (!s) {
      json(res, 404, { error: "unknown session token" });
      return true;
    }
    if (m[2] === "status") {
      json(res, 200, view(s));
      return true;
    }
    streamEvents(res, s);
    return true;
  }

  if (path.startsWith("/api/")) {
    json(res, 404, { error: "not found" });
    return true;
  }
  return false;
}

function streamEvents(res: ServerResponse, s: Session): void {
  cors(res);
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
  });
  const send = (sess: Session) => res.write(`data: ${JSON.stringify(view(sess))}\n\n`);
  send(s); // initial snapshot
  const unsubscribe = subscribe(s, send);
  const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
  res.on("close", () => {
    clearInterval(ping);
    unsubscribe();
  });
}

export function createServer(): http.Server {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    handleApi(req, res, url)
      .then((handled) => {
        if (handled) return;
        if (!handleProxyRequest(req, res)) {
          res.writeHead(404, { "content-type": "text/plain" });
          res.end("Not found.");
        }
      })
      .catch((err) => {
        log.error("request handler error", { err: String(err) });
        if (!res.headersSent) {
          res.writeHead(500, { "content-type": "text/plain" });
          res.end("Internal error.");
        }
      });
  });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      handleProxyUpgrade(req, socket, head);
    } catch (err) {
      log.error("upgrade handler error", { err: String(err) });
      socket.destroy();
    }
  });

  return server;
}
