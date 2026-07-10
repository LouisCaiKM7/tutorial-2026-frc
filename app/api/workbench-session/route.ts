/**
 * Server-side WPILib workbench session route (ARCHITECTURE.md §4).
 *
 * Replaces the earlier "issue a token for a mentor-run VPS orchestrator" design.
 * There is no more orchestrator, no more Docker container fleet on a separate always-on
 * host, and no more reverse-proxy token scheme: this route creates (or resumes) a
 * per-(studentId, lessonId) Vercel Sandbox microVM directly, booted from the
 * `wpilib-lesson` image in Vercel Container Registry (VCR; see
 * infra/wpilib-container/Dockerfile), starts the container's services inside it, and
 * hands back the sandbox's own public per-port URLs. The browser talks to those URLs
 * directly — this route is same-origin only so the Vercel project's Sandbox
 * credentials (OIDC token in production, `VERCEL_OIDC_TOKEN`/`VERCEL_TOKEN` locally)
 * never reach the client.
 *
 * Auth: the @vercel/sandbox SDK reads its own credentials from the environment
 * (automatic OIDC on Vercel; `VERCEL_OIDC_TOKEN` from `vercel env pull` locally, or
 * `VERCEL_TOKEN`/`VERCEL_TEAM_ID`/`VERCEL_PROJECT_ID` for non-Vercel hosting) — see
 * https://vercel.com/docs/sandbox/concepts/authentication. Nothing app-specific to
 * configure here beyond `WPILIB_SANDBOX_IMAGE` (see .env.local.example).
 */

import { Sandbox } from "@vercel/sandbox";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A real end-to-end run (cold sandbox: no snapshot to resume from yet) measured
// Sandbox.getOrCreate() alone taking ~30s; leave real headroom over that plus the
// ready-poll budget below. Requires a Vercel plan whose function timeout allows this
// (Hobby's default is lower) — see ARCHITECTURE.md §9's Sandbox concurrency/plan note.
export const maxDuration = 90;

// Bare repository name/tag resolves against VCR for the authenticated project — no
// need to hardcode the team/project slug (see infra/wpilib-container/Dockerfile).
const WPILIB_IMAGE = process.env.WPILIB_SANDBOX_IMAGE ?? "wpilib-lesson:latest";
const SANDBOX_TIMEOUT_MS = Number(process.env.WPILIB_SANDBOX_TIMEOUT_MS ?? 30 * 60 * 1000);
const SANDBOX_VCPUS = Number(process.env.WPILIB_SANDBOX_VCPUS ?? 2);

// code-server (Editor tab), HALSimWS telemetry, noVNC (Sim GUI tab) — see entrypoint.sh.
const EDITOR_PORT = 8080;
const HALSIMWS_PORT = 3300;
const NOVNC_PORT = 6080;
const PORTS = [EDITOR_PORT, HALSIMWS_PORT, NOVNC_PORT] as const;

// Bound how long this request blocks waiting for code-server to actually answer before
// falling back to a "starting" response the client can poll/retry against — keeps the
// route well under Vercel's function timeout even on a cold image pull.
const READY_POLL_BUDGET_MS = 25_000;
const READY_POLL_INTERVAL_MS = 1_000;

type SessionResponseBody = {
  status: "ready" | "starting";
  sandboxId: string;
  editorUrl: string;
  simUrl: string;
  halsimwsUrl: string;
  expiresAt: number;
};

type ErrorBody = { status: "error"; code: string; error: string };

function sandboxName(studentId: string, lessonId: string): string {
  // Sandbox names must be unique within the project; scope by both ids so each
  // student gets their own persistent sandbox per lesson (resumable across visits).
  const raw = `wpilib-${studentId}-${lessonId}`.toLowerCase();
  return raw.replace(/[^a-z0-9-]/g, "-").slice(0, 63);
}

/** Start (or restart, after a resume) the container's services inside the sandbox. */
async function startServices(sandbox: Sandbox, lessonId: string): Promise<void> {
  await sandbox.runCommand({
    cmd: "bash",
    args: ["/home/coder/entrypoint.sh"],
    detached: true,
    env: { LESSON_ID: lessonId },
  });
}

/** Poll code-server from inside the sandbox until it answers or the budget runs out. */
async function waitForEditorReady(sandbox: Sandbox): Promise<boolean> {
  const deadline = Date.now() + READY_POLL_BUDGET_MS;
  while (Date.now() < deadline) {
    try {
      const result = await sandbox.runCommand({
        cmd: "curl",
        args: ["-s", "-o", "/dev/null", "-w", "%{http_code}", `http://localhost:${EDITOR_PORT}/`],
      });
      const code = (await result.stdout()).trim();
      if (code.startsWith("2") || code.startsWith("3")) return true;
    } catch {
      /* sandbox not reachable yet — keep polling within the budget */
    }
    await new Promise((r) => setTimeout(r, READY_POLL_INTERVAL_MS));
  }
  return false;
}

function buildUrls(sandbox: Sandbox) {
  const editorUrl = sandbox.domain(EDITOR_PORT);
  const halsimBase = sandbox.domain(HALSIMWS_PORT);
  const simBase = sandbox.domain(NOVNC_PORT);
  return {
    editorUrl,
    // HALSimWS speaks a plain WebSocket at /wpilibws; sandbox.domain() always returns
    // an https:// origin, so swap the scheme rather than assuming ws vs wss.
    halsimwsUrl: `${halsimBase.replace(/^http/, "ws")}/wpilibws`,
    // noVNC's chromeless client, auto-connecting to its own websockify endpoint.
    simUrl: `${simBase}/vnc_lite.html?autoconnect=true&resize=scale&reconnect=true&path=websockify`,
  };
}

export async function POST(request: Request): Promise<NextResponse<SessionResponseBody | ErrorBody>> {
  let body: { studentId?: string; lessonId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { status: "error", code: "invalid_json", error: "invalid JSON body" },
      { status: 400 },
    );
  }

  const studentId = (body.studentId ?? "").trim();
  const lessonId = (body.lessonId ?? "").trim();
  if (!studentId || !lessonId) {
    return NextResponse.json(
      {
        status: "error",
        code: "invalid_request",
        error: "studentId and lessonId are required",
      },
      { status: 400 },
    );
  }

  const name = sandboxName(studentId, lessonId);

  try {
    const sandbox = await Sandbox.getOrCreate({
      name,
      image: WPILIB_IMAGE,
      ports: [...PORTS],
      timeout: SANDBOX_TIMEOUT_MS,
      resources: { vcpus: SANDBOX_VCPUS },
      resume: true, // resume immediately so onResume is awaited before we respond
      tags: { app: "wpilib-workbench", lessonId },
      onCreate: (sbx) => startServices(sbx, lessonId),
      onResume: (sbx) => startServices(sbx, lessonId),
    });

    const { editorUrl, halsimwsUrl, simUrl } = buildUrls(sandbox);
    const ready = await waitForEditorReady(sandbox);

    const responseBody: SessionResponseBody = {
      status: ready ? "ready" : "starting",
      sandboxId: sandbox.name,
      editorUrl,
      simUrl,
      halsimwsUrl,
      expiresAt: Date.now() + (sandbox.timeout ?? SANDBOX_TIMEOUT_MS),
    };
    return NextResponse.json(responseBody, { status: ready ? 200 : 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = /image_not_ready/i.test(message)
      ? "image_not_ready"
      : /credential|oidc|unauthoriz/i.test(message)
        ? "sandbox_unconfigured"
        : "sandbox_error";
    const status = code === "sandbox_unconfigured" ? 503 : 502;
    return NextResponse.json({ status: "error", code, error: message }, { status });
  }
}
