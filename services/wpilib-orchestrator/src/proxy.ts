/**
 * Reverse proxy for a student's container. THREE DISTINCT channels, per the
 * WpilibWorkbenchProps contract (ARCHITECTURE.md section 4):
 *
 *   1. code-server UI (HTTP + its own websockets)  -> container :8080
 *   2. HALSimWS telemetry (separate websocket)      -> container :3300 /wpilibws
 *   3. noVNC Sim GUI (HTTP static + a websocket)     -> container :6080
 *
 * Routing avoids code-server's finicky sub-path support by serving it at ROOT and
 * carrying the session token in a cookie:
 *   - GET /s/<token>            -> validate, set cookie `wpilib_token`, 302 to "/"
 *   - GET /vnc/<token>(/path)?  -> validate, proxy to :6080 (prefix stripped from path)
 *   - any other HTTP path       -> resolve token from cookie, proxy to :8080 (same path)
 *   - WS /halsim/<token>        -> proxy to :3300 (path rewritten to /wpilibws)
 *   - WS /vnc/<token>/websockify -> proxy to :6080 (path left as-is)
 *   - any other WS              -> resolve token from cookie, proxy to :8080 (code-server WS)
 *
 * A browser therefore holds one active workbench container at a time (one cookie),
 * which matches classroom use (one lesson open at a time). The HALSimWS and noVNC
 * tokens live in the URL, so neither channel depends on the cookie.
 */

import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import httpProxy from "http-proxy";
import { config } from "./config.js";
import { log } from "./logger.js";
import { getByToken, tokenExpired, touch, type Session } from "./sessions.js";

const COOKIE = "wpilib_token";

const proxy = httpProxy.createProxyServer({
  ws: true,
  xfwd: true,
  // code-server sends large workbench payloads; don't buffer/limit aggressively.
  proxyTimeout: 0,
});

proxy.on("error", (err, _req, resOrSocket) => {
  log.warn("proxy error", { err: String(err) });
  const res = resOrSocket as ServerResponse | Duplex;
  if ("writeHead" in res && !res.headersSent) {
    (res as ServerResponse).writeHead(502, { "content-type": "text/plain" });
    (res as ServerResponse).end("Bad gateway (container unreachable).");
  } else if ("destroy" in res) {
    (res as Duplex).destroy();
  }
});

/**
 * The code-server iframe is embedded cross-site (Vercel page -> orchestrator iframe),
 * so the session cookie must be `SameSite=None; Secure` (plus `Partitioned`/CHIPS for
 * third-party-cookie phase-out) or the browser won't send it back inside the iframe.
 * Over plain HTTP (local/LAN dev) fall back to `SameSite=Lax` since `Secure` cookies
 * aren't stored without TLS. Secure-ness is detected via the TLS-terminating proxy's
 * X-Forwarded-Proto header (Caddy/nginx), or a direct TLS socket.
 */
function cookieHeader(req: IncomingMessage, token: string): string {
  const xfProto = req.headers["x-forwarded-proto"];
  const proto = Array.isArray(xfProto) ? xfProto[0] : xfProto;
  const secure = proto === "https" || (req.socket as { encrypted?: boolean }).encrypted === true;
  const base = `${COOKIE}=${token}; Path=/; HttpOnly`;
  return secure
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function resolveReady(token: string | undefined): Session | { error: string; code: number } {
  if (!token) return { error: "no session token", code: 401 };
  const s = getByToken(token);
  if (!s) return { error: "unknown session token", code: 401 };
  if (tokenExpired(s)) return { error: "session token expired", code: 440 };
  if (s.status !== "ready" || s.httpPort === undefined) {
    return { error: `session not ready (status: ${s.status})`, code: 425 };
  }
  return s;
}

function httpTarget(s: Session): string {
  return `http://127.0.0.1:${s.httpPort}`;
}

/** Returns true if this request was a proxy request it handled (or rejected). */
export function handleProxyRequest(req: IncomingMessage, res: ServerResponse): boolean {
  const url = req.url ?? "/";

  // 1) Session bootstrap: /s/<token> -> set cookie, redirect to root.
  const bootstrap = url.match(/^\/s\/([a-f0-9]{48})\/?$/);
  if (bootstrap) {
    const token = bootstrap[1];
    const s = getByToken(token);
    if (!s || tokenExpired(s)) {
      res.writeHead(401, { "content-type": "text/plain" });
      res.end("Invalid or expired session.");
      return true;
    }
    if (s.status !== "ready") {
      // Not ready yet — serve a tiny auto-refreshing holding page.
      res.writeHead(200, { "content-type": "text/html" });
      res.end(
        `<!doctype html><meta http-equiv="refresh" content="2">` +
          `<body style="font-family:sans-serif;padding:2rem">Starting your workbench` +
          ` (status: ${s.status})…</body>`,
      );
      return true;
    }
    res.writeHead(302, {
      "set-cookie": cookieHeader(req, token),
      location: "/",
    });
    res.end();
    return true;
  }

  // 1b) noVNC Sim GUI: /vnc/<token>(/path)? -> container :6080, prefix stripped.
  const vnc = url.match(/^\/vnc\/([a-f0-9]{48})(\/.*)?$/);
  if (vnc) {
    const token = vnc[1];
    const s = getByToken(token);
    if (!s || tokenExpired(s)) {
      res.writeHead(401, { "content-type": "text/plain" });
      res.end("Invalid or expired session.");
      return true;
    }
    if (s.status !== "ready" || s.vncPort === undefined) {
      res.writeHead(425, { "content-type": "text/plain" });
      res.end(`session not ready (status: ${s.status})`);
      return true;
    }
    touch(s);
    // websockify's --web static file server maps the request path directly onto
    // files in its served directory — it doesn't know about our /vnc/<token> prefix.
    req.url = vnc[2] || "/";
    proxy.web(req, res, { target: `http://127.0.0.1:${s.vncPort}` });
    return true;
  }

  // Never proxy the orchestrator's own API namespace.
  if (url.startsWith("/api/")) return false;

  // 2) Everything else: resolve token from cookie and proxy to code-server root.
  const token = parseCookies(req.headers.cookie)[COOKIE];
  const resolved = resolveReady(token);
  if ("error" in resolved) {
    res.writeHead(resolved.code, { "content-type": "text/plain" });
    res.end(resolved.error);
    return true;
  }
  touch(resolved);
  proxy.web(req, res, { target: httpTarget(resolved) });
  return true;
}

/** Handle a WebSocket upgrade: HALSimWS by URL token, else code-server by cookie. */
export function handleProxyUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
  const url = req.url ?? "/";

  const halsim = url.match(/^\/halsim\/([a-f0-9]{48})\/?$/);
  if (halsim) {
    const s = getByToken(halsim[1]);
    if (!s || tokenExpired(s) || s.status !== "ready" || s.simPort === undefined) {
      socket.destroy();
      return;
    }
    touch(s);
    // Rewrite the path to the container's HALSimWS resource path.
    req.url = config.simWsPath;
    proxy.ws(req, socket, head, { target: `ws://127.0.0.1:${s.simPort}` });
    return;
  }

  const vnc = url.match(/^\/vnc\/([a-f0-9]{48})\/websockify$/);
  if (vnc) {
    const s = getByToken(vnc[1]);
    if (!s || tokenExpired(s) || s.status !== "ready" || s.vncPort === undefined) {
      socket.destroy();
      return;
    }
    touch(s);
    // websockify's websocket tunnel endpoint doesn't inspect the request path.
    proxy.ws(req, socket, head, { target: `ws://127.0.0.1:${s.vncPort}` });
    return;
  }

  // code-server's own websockets — resolve via cookie.
  const token = parseCookies(req.headers.cookie)[COOKIE];
  const s = token ? getByToken(token) : undefined;
  if (!s || tokenExpired(s) || s.status !== "ready" || s.httpPort === undefined) {
    socket.destroy();
    return;
  }
  touch(s);
  proxy.ws(req, socket, head, { target: `ws://127.0.0.1:${s.httpPort}` });
}
