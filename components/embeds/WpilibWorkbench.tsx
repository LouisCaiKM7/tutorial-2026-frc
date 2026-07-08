"use client";

import * as React from "react";
import { updateWorkspaceSnapshot } from "@/lib/workspace-store";
import type { WpilibWorkbenchProps, WpilibWorkbenchStatus } from "@/lib/types";

/**
 * Real WpilibWorkbench (ARCHITECTURE.md §4). Owns TWO connections to the student's
 * per-session code-server container, both via the orchestrator's reverse proxy:
 *
 *   1. an <iframe> to the code-server IDE (HTTP + its own websockets)
 *   2. a SEPARATE WebSocket to HALSimWS telemetry (port 3300 /wpilibws) — only when
 *      mode === "editor+sim"; it connects once the student actually runs a simulation.
 *
 * Lifecycle (queued -> starting -> ready -> error) comes from the orchestrator over
 * Server-Sent Events, surfaced through onStatusChange/onError. Idle-timeout container
 * reclamation shows a "session expired, resume" affordance rather than a dead iframe.
 *
 * The shared WorkspaceSnapshot store is written so AiAssistantPanel keeps working exactly
 * as it did against the stub (it can't read cross-origin iframe file contents, so those
 * fields degrade gracefully — see ARCHITECTURE.md §4.3).
 */

const ORCH_BASE = (
  process.env.NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL ?? "http://localhost:9800"
).replace(/\/+$/, "");

function toWs(base: string): string {
  return base.replace(/^http/, "ws");
}

interface SessionInfo {
  token: string;
  iframeUrl: string;
  halsimwsPath: string;
  eventsUrl: string;
  statusUrl: string;
}

/** Build session URLs from a token we were handed (server-issued authToken path). */
function sessionFromToken(token: string): SessionInfo {
  return {
    token,
    iframeUrl: `/s/${token}`,
    halsimwsPath: `/halsim/${token}`,
    eventsUrl: `/api/session/${token}/events`,
    statusUrl: `/api/session/${token}/status`,
  };
}

/**
 * Obtain a session token. Tries the same-origin server route first (secure, Vercel-friendly),
 * then falls back to a direct orchestrator POST (dev / classroom-LAN without a server issuer).
 */
async function issueToken(studentId: string, lessonId: string): Promise<string> {
  const payload = JSON.stringify({ studentId, lessonId });
  try {
    const res = await fetch("/api/workbench-session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
    });
    if (res.ok) {
      const body = (await res.json()) as { authToken?: string };
      if (body.authToken) return body.authToken;
    }
    // 404 (route absent) or other -> fall through to the direct orchestrator call.
  } catch {
    /* same-origin route unavailable; try the orchestrator directly */
  }

  const res = await fetch(`${ORCH_BASE}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload,
  });
  if (!res.ok) throw new Error(`orchestrator returned ${res.status}`);
  const body = (await res.json()) as { authToken: string };
  return body.authToken;
}

interface SimTelemetry {
  connected: boolean;
  frameCount: number;
  recent: string[];
}

export function WpilibWorkbench({
  lessonId,
  studentId,
  mode,
  authToken,
  onStatusChange,
  onError,
  className,
  style,
}: WpilibWorkbenchProps) {
  const [status, setStatus] = React.useState<WpilibWorkbenchStatus>("queued");
  const [expired, setExpired] = React.useState(false);
  const [session, setSession] = React.useState<SessionInfo | null>(null);
  const [reconnectNonce, setReconnectNonce] = React.useState(0);
  const [maximized, setMaximized] = React.useState(false);
  const [sim, setSim] = React.useState<SimTelemetry>({
    connected: false,
    frameCount: 0,
    recent: [],
  });

  // Keep latest callbacks without re-subscribing effects on every render.
  const onStatusChangeRef = React.useRef(onStatusChange);
  const onErrorRef = React.useRef(onError);
  React.useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
    onErrorRef.current = onError;
  });

  const applyStatus = React.useCallback((next: WpilibWorkbenchStatus, reason?: string) => {
    setStatus(next);
    onStatusChangeRef.current?.(next);
    if (next === "error" && reason) onErrorRef.current?.(reason);
  }, []);

  // --- 1) Provision (or attach to) a session, then subscribe to status via SSE. ---
  React.useEffect(() => {
    let cancelled = false;
    let events: EventSource | null = null;
    setExpired(false);
    setStatus("queued");
    setSession(null);

    async function attach() {
      try {
        let info: SessionInfo;
        if (authToken) {
          // Preferred production path: a token already issued server-side (props).
          info = sessionFromToken(authToken);
        } else {
          // Otherwise issue one now. Prefer the same-origin server route (keeps the
          // orchestrator secret + container-spawning off the public client, works on
          // Vercel); fall back to a direct orchestrator POST for dev/LAN setups.
          const token = await issueToken(studentId, lessonId);
          info = sessionFromToken(token);
        }
        if (cancelled) return;
        setSession(info);

        events = new EventSource(`${ORCH_BASE}${info.eventsUrl}`);
        events.onmessage = (ev) => {
          if (cancelled) return;
          try {
            const data = JSON.parse(ev.data) as {
              status: WpilibWorkbenchStatus;
              errorReason?: string;
            };
            applyStatus(data.status, data.errorReason);
          } catch {
            /* ignore malformed frames */
          }
        };
        events.onerror = () => {
          // The stream dropped. If the token is gone (idle reclamation), the status
          // endpoint 404s -> treat as expired and offer reconnect.
          void fetch(`${ORCH_BASE}${info.statusUrl}`)
            .then((r) => {
              if (!cancelled && r.status === 404) {
                setExpired(true);
                onErrorRef.current?.("session expired — container reclaimed after idle timeout");
                events?.close();
              }
            })
            .catch(() => {
              /* orchestrator unreachable; SSE will auto-retry */
            });
        };
      } catch (err) {
        if (!cancelled) applyStatus("error", err instanceof Error ? err.message : String(err));
      }
    }

    void attach();
    return () => {
      cancelled = true;
      events?.close();
    };
  }, [lessonId, studentId, authToken, reconnectNonce, applyStatus]);

  // --- 2) Mirror lifecycle into the shared WorkspaceSnapshot (AI-assistant bridge). ---
  React.useEffect(() => {
    if (status === "ready") {
      updateWorkspaceSnapshot(lessonId, {
        activeFile: "src/main/java/frc/robot/RobotContainer.java",
        lastRunState: "idle",
      });
    } else if (status === "error") {
      updateWorkspaceSnapshot(lessonId, { lastRunState: "error" });
    }
  }, [status, lessonId]);

  // --- 3) HALSimWS telemetry: separate channel, connects only when a sim is running. ---
  React.useEffect(() => {
    if (mode !== "editor+sim" || status !== "ready" || !session || expired) return;

    let closed = false;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const url = `${toWs(ORCH_BASE)}${session.halsimwsPath}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        setSim((s) => ({ ...s, connected: true }));
        updateWorkspaceSnapshot(lessonId, { lastRunState: "running" });
      };
      ws.onmessage = (ev) => {
        setSim((s) => {
          const line = typeof ev.data === "string" ? ev.data : "[binary frame]";
          const recent = [line, ...s.recent].slice(0, 6);
          return { connected: true, frameCount: s.frameCount + 1, recent };
        });
      };
      const onDown = () => {
        if (closed) return;
        setSim((s) => (s.connected ? { ...s, connected: false } : s));
        updateWorkspaceSnapshot(lessonId, { lastRunState: "stopped" });
        // HALSimWS only exists while `simulateJava` runs; retry so the panel goes
        // live automatically the moment the student starts a simulation.
        retry = setTimeout(connect, 3000);
      };
      ws.onclose = onDown;
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, [mode, status, session, expired, lessonId]);

  const reconnect = React.useCallback(() => {
    setSim({ connected: false, frameCount: 0, recent: [] });
    setReconnectNonce((n) => n + 1);
  }, []);

  const toggleMaximized = React.useCallback(() => setMaximized((v) => !v), []);

  // Esc restores from fullscreen — a lesson page has no other modal competing for it while
  // the workbench is maximized, and it matches every other fullscreen-toggle affordance.
  React.useEffect(() => {
    if (!maximized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMaximized(false);
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [maximized]);

  const showSim = mode === "editor+sim";

  return (
    <div
      className={
        "flex min-h-[420px] flex-col overflow-hidden border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900" +
        (maximized
          ? " fixed inset-2 z-50 rounded-lg border shadow-2xl sm:inset-4"
          : " rounded-lg border" + (className ? ` ${className}` : ""))
      }
      style={maximized ? undefined : style}
      data-testid="wpilib-workbench"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-1.5 text-xs dark:border-slate-800">
        <span className="font-semibold text-slate-600 dark:text-slate-300">
          WPILib Workbench — lesson <code>{lessonId}</code>
        </span>
        <div className="flex items-center gap-2">
          <StatusBadge status={status} expired={expired} />
          <button
            type="button"
            onClick={toggleMaximized}
            title={maximized ? "Restore (Esc)" : "Maximize"}
            aria-label={maximized ? "Restore workbench to original size" : "Maximize workbench"}
            className="rounded border border-slate-300 px-1.5 py-0.5 font-mono text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {maximized ? "⤡" : "⤢"}
          </button>
        </div>
      </div>

      <div className="relative flex-1">
        {session && status === "ready" && !expired ? (
          <iframe
            key={session.token}
            title={`WPILib code-server — ${lessonId}`}
            src={`${ORCH_BASE}${session.iframeUrl}`}
            className="h-full min-h-[360px] w-full border-0"
            allow="clipboard-read; clipboard-write"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals"
          />
        ) : (
          <Overlay status={status} expired={expired} onReconnect={reconnect} />
        )}
      </div>

      {showSim ? <TelemetryPanel sim={sim} ready={status === "ready" && !expired} /> : null}
    </div>
  );
}

function StatusBadge({
  status,
  expired,
}: {
  status: WpilibWorkbenchStatus;
  expired: boolean;
}) {
  const label = expired ? "expired" : status;
  const color = expired
    ? "bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100"
    : status === "ready"
      ? "bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100"
      : status === "error"
        ? "bg-red-200 text-red-900 dark:bg-red-900 dark:text-red-100"
        : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  return (
    <span className={`rounded-full px-2 py-0.5 font-medium uppercase tracking-wide ${color}`}>
      {label}
    </span>
  );
}

function Overlay({
  status,
  expired,
  onReconnect,
}: {
  status: WpilibWorkbenchStatus;
  expired: boolean;
  onReconnect: () => void;
}) {
  if (expired) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Your workbench session expired after a period of inactivity.
        </p>
        <button
          type="button"
          onClick={onReconnect}
          className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
        >
          Resume session
        </button>
      </div>
    );
  }
  const msg =
    status === "error"
      ? "Could not start your workbench. Check the orchestrator, or ask your mentor."
      : status === "queued"
        ? "Queued — waiting for a free workbench slot…"
        : "Starting your workbench (first start warms up in a few seconds)…";
  return (
    <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 p-6 text-center">
      {status !== "error" ? (
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
      ) : null}
      <p className="max-w-md text-sm text-slate-600 dark:text-slate-300">{msg}</p>
      {status === "error" ? (
        <button
          type="button"
          onClick={onReconnect}
          className="rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

function TelemetryPanel({ sim, ready }: { sim: SimTelemetry; ready: boolean }) {
  return (
    <div className="border-t border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
      <div className="mb-1 flex items-center gap-2">
        <span
          className={`inline-block h-2 w-2 rounded-full ${
            sim.connected ? "bg-emerald-500" : "bg-slate-400"
          }`}
        />
        <span className="font-semibold text-slate-600 dark:text-slate-300">HALSimWS telemetry</span>
        <span className="text-slate-400">
          {sim.connected
            ? `live · ${sim.frameCount} frames`
            : ready
              ? "waiting for a running simulation (click Simulate in the IDE)"
              : "workbench not ready"}
        </span>
      </div>
      {sim.recent.length > 0 ? (
        <pre className="max-h-24 overflow-auto rounded bg-slate-100 p-2 text-[10px] leading-tight text-slate-600 dark:bg-slate-900 dark:text-slate-400">
          {sim.recent.join("\n")}
        </pre>
      ) : null}
    </div>
  );
}
