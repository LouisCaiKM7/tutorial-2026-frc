"use client";

import * as React from "react";
import { updateWorkspaceSnapshot } from "@/lib/workspace-store";
import type { WpilibWorkbenchProps, WpilibWorkbenchStatus } from "@/lib/types";

/**
 * STUB — realistic placeholder matching `WpilibWorkbenchProps` (ARCHITECTURE.md §4).
 *
 * Real implementation (iframe to a per-student code-server container + a HALSimWS
 * WebSocket, both reverse-proxied through the orchestrator service) is the WPILib Embed
 * Coding Agent's scope, gated on the Day-0 spike (see AGENTS.md / ARCHITECTURE.md §10).
 * Do not build the orchestrator or container image here.
 *
 * This stub still honors the contract's *shape*: it fires `onStatusChange` through a
 * plausible queued -> starting -> ready lifecycle, and writes a placeholder
 * `WorkspaceSnapshot` (ARCHITECTURE.md §4.3) so `AiAssistantPanel` has something real to
 * read from the shared store, proving the bridge works end-to-end before either embed's
 * real backend exists.
 */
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

  React.useEffect(() => {
    setStatus("queued");
    onStatusChange?.("queued");

    const startingTimer = window.setTimeout(() => {
      setStatus("starting");
      onStatusChange?.("starting");
    }, 300);

    const readyTimer = window.setTimeout(() => {
      setStatus("ready");
      onStatusChange?.("ready");
      updateWorkspaceSnapshot(lessonId, {
        activeFile: "src/main/java/frc/robot/RobotContainer.java",
        lastRunState: "idle",
      });
    }, 900);

    return () => {
      window.clearTimeout(startingTimer);
      window.clearTimeout(readyTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only re-run per lessonId
  }, [lessonId]);

  return (
    <div
      className={
        "flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-900" +
        (className ? ` ${className}` : "")
      }
      style={style}
      data-testid="wpilib-workbench-stub"
    >
      <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        WPILib Workbench — pending orchestrator implementation, see ARCHITECTURE.md §4
      </span>
      <p className="max-w-md text-sm text-slate-600 dark:text-slate-300">
        In the real implementation this panel is an embedded code-server IDE
        (lesson <code>{lessonId}</code>, student <code>{studentId}</code>, mode{" "}
        <code>{mode}</code>) plus a HALSimWS telemetry connection, both proxied through the
        WPILib orchestrator service.
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-left text-xs text-slate-500 dark:text-slate-400">
        <dt className="font-medium">Status</dt>
        <dd>{status}</dd>
        <dt className="font-medium">Auth token</dt>
        <dd>{authToken ? "provided" : "none (dev stub)"}</dd>
      </dl>
      <button
        type="button"
        onClick={() => onError?.("Simulated error — stub has no real backend to fail against.")}
        className="text-xs text-slate-400 underline-offset-2 hover:underline dark:text-slate-500"
      >
        Simulate onError (dev only)
      </button>
    </div>
  );
}
