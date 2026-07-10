"use client";

import * as React from "react";
import { updateWorkspaceSnapshot } from "@/lib/workspace-store";
import type { WpilibWorkbenchProps, WpilibWorkbenchStatus } from "@/lib/types";

/**
 * Real WpilibWorkbench (ARCHITECTURE.md §4). Owns THREE connections to the student's
 * per-session Vercel Sandbox (a Firecracker microVM booted from the `wpilib-lesson`
 * image, provisioned on demand by the same-origin `/api/workbench-session` route — no
 * more mentor-run VPS orchestrator or reverse-proxy token scheme; the sandbox exposes
 * its own public HTTPS URL per port directly, and the browser talks to those URLs):
 *
 *   1. an <iframe> to the code-server IDE (HTTP + its own websockets) — "Editor" tab.
 *   2. an <iframe> running noVNC's chromeless client against the sandbox's headless
 *      X display (the real WPILib Sim GUI, captured by VNC) — "Simulation" tab. Both
 *      iframes stay mounted at all times once the session is ready; only visibility is
 *      toggled between tabs, so switching tabs never forces a VNC reconnect or blows
 *      away code-server's in-memory editor state.
 *   3. a SEPARATE WebSocket to HALSimWS telemetry (port 3300 /wpilibws) — only when
 *      mode === "editor+sim"; it connects once the student actually runs a simulation.
 *      It doesn't render a raw frame log — it just drives the "Simulation" tab's status
 *      dot and the shared WorkspaceSnapshot's lastRunState.
 *
 * Lifecycle (queued -> starting -> ready -> error): `/api/workbench-session` creates or
 * resumes the sandbox and waits briefly (bounded, see the route) for code-server to
 * actually answer before responding. If it isn't ready yet the route returns 202
 * `{ status: "starting" }` with the same URLs (they're valid as soon as the sandbox's
 * ports are registered, even before the process inside is listening) and this component
 * polls the same route — which is idempotent, `Sandbox.getOrCreate` — until it flips to
 * "ready" or a bounded retry budget runs out.
 *
 * The shared WorkspaceSnapshot store is written so AiAssistantPanel keeps working exactly
 * as it did against the stub (it can't read cross-origin iframe file contents, so those
 * fields degrade gracefully — see ARCHITECTURE.md §4.3).
 */

interface SessionInfo {
  sandboxId: string;
  editorUrl: string;
  simUrl: string;
  halsimwsUrl: string;
  expiresAt: number;
}

type SessionResponse =
  | ({ status: "ready" | "starting" } & SessionInfo)
  | { status: "error"; code: string; error: string };

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 15; // ~45s of polling on top of the route's own bounded wait

async function requestSession(studentId: string, lessonId: string): Promise<SessionResponse> {
  const res = await fetch("/api/workbench-session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studentId, lessonId }),
  });
  const body = (await res.json()) as SessionResponse;
  if (!res.ok && body.status !== "starting") {
    if (body.status === "error") return body;
    return { status: "error", code: "http_error", error: `workbench-session returned ${res.status}` };
  }
  return body;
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
  const [activeTab, setActiveTab] = React.useState<"editor" | "sim">("editor");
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

  // --- 1) Provision (or resume) the sandbox, polling until code-server answers. ---
  React.useEffect(() => {
    let cancelled = false;
    setExpired(false);
    setStatus("queued");
    setSession(null);

    async function attach() {
      applyStatus("starting");
      for (let attempt = 0; attempt <= MAX_POLL_ATTEMPTS; attempt++) {
        if (cancelled) return;
        let result: SessionResponse;
        try {
          result = await requestSession(studentId, lessonId);
        } catch (err) {
          if (!cancelled) {
            applyStatus("error", err instanceof Error ? err.message : String(err));
          }
          return;
        }
        if (cancelled) return;

        if (result.status === "error") {
          applyStatus("error", result.error);
          return;
        }
        if (result.status === "ready") {
          setSession({
            sandboxId: result.sandboxId,
            editorUrl: result.editorUrl,
            simUrl: result.simUrl,
            halsimwsUrl: result.halsimwsUrl,
            expiresAt: result.expiresAt,
          });
          applyStatus("ready");
          return;
        }
        // status === "starting" — wait and retry (Sandbox.getOrCreate is idempotent).
        await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
      }
      if (!cancelled) {
        applyStatus("error", "workbench took too long to start — please retry");
      }
    }

    void attach();
    return () => {
      cancelled = true;
    };
  }, [lessonId, studentId, reconnectNonce, applyStatus]);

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
      ws = new WebSocket(session.halsimwsUrl);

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

  // --- 4) Sandbox lifetime: flag as expired once past its reported expiresAt. ---
  React.useEffect(() => {
    if (status !== "ready" || !session) return;
    const msLeft = session.expiresAt - Date.now();
    if (msLeft <= 0) {
      setExpired(true);
      return;
    }
    const t = setTimeout(() => setExpired(true), msLeft);
    return () => clearTimeout(t);
  }, [status, session]);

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

      {showSim ? (
        <div className="flex items-center gap-1 border-b border-slate-200 px-2 pt-1.5 text-xs dark:border-slate-800">
          <TabButton active={activeTab === "editor"} onClick={() => setActiveTab("editor")}>
            Editor
          </TabButton>
          <TabButton active={activeTab === "sim"} onClick={() => setActiveTab("sim")}>
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                sim.connected ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
            Simulation
          </TabButton>
        </div>
      ) : null}

      <div className="relative flex-1">
        {session && status === "ready" && !expired ? (
          <>
            <iframe
              key={session.sandboxId}
              title={`WPILib code-server — ${lessonId}`}
              src={session.editorUrl}
              className={
                "h-full min-h-[360px] w-full border-0" +
                (showSim && activeTab !== "editor" ? " hidden" : "")
              }
              allow="clipboard-read; clipboard-write"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals"
            />
            {showSim ? (
              <div
                className={
                  "flex h-full min-h-[360px] w-full flex-col" +
                  (activeTab !== "sim" ? " hidden" : "")
                }
              >
                {!sim.connected ? (
                  <p className="border-b border-slate-200 bg-slate-100 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Run <strong>WPILib: Simulate Robot Code</strong> in the editor to start the
                    simulation.
                  </p>
                ) : null}
                <iframe
                  key={`${session.sandboxId}-vnc`}
                  title={`WPILib Sim GUI — ${lessonId}`}
                  src={session.simUrl}
                  className="h-full min-h-[300px] w-full flex-1 border-0"
                  allow="clipboard-read; clipboard-write"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                />
              </div>
            ) : null}
          </>
        ) : (
          <Overlay status={status} expired={expired} onReconnect={reconnect} />
        )}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-1 font-medium " +
        (active
          ? "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200")
      }
    >
      {children}
    </button>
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
      ? "Could not start your workbench. Please retry, or ask your mentor."
      : status === "queued"
        ? "Queued — preparing your workbench…"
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
