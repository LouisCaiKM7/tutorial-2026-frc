/**
 * Server-side WPILib workbench token issuer (ARCHITECTURE.md §4 "authToken").
 *
 * Why this exists: when the site is public (e.g. deployed on Vercel), the browser must NOT
 * hold the orchestrator's API key, and must not be able to spin up containers directly. This
 * same-origin route runs on the server, holds the secret, and asks the orchestrator for a
 * short-lived session token on the client's behalf. The browser then connects the iframe /
 * HALSimWS socket straight to the (separately hosted, TLS-fronted) orchestrator using that
 * token — see components/embeds/WpilibWorkbench.tsx.
 *
 * The orchestrator + Docker container fleet CANNOT run on Vercel (serverless, no Docker); it
 * runs on a separate always-on host. Point these envs at it:
 *   WPILIB_ORCHESTRATOR_INTERNAL_URL  server-to-orchestrator URL (may be private)
 *   WPILIB_ORCHESTRATOR_API_KEY       shared secret (orchestrator ORCH_API_KEY)
 *   NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL  public TLS URL the browser uses for iframe/ws
 */

import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORCH_INTERNAL =
  process.env.WPILIB_ORCHESTRATOR_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL ??
  "";

export async function POST(request: Request) {
  if (!ORCH_INTERNAL) {
    return NextResponse.json(
      { error: "workbench orchestrator not configured on the server" },
      { status: 503 },
    );
  }

  let body: { studentId?: string; lessonId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const studentId = (body.studentId ?? "").trim();
  const lessonId = (body.lessonId ?? "").trim();
  if (!studentId || !lessonId) {
    return NextResponse.json(
      { error: "studentId and lessonId are required" },
      { status: 400 },
    );
  }

  const headers: Record<string, string> = { "content-type": "application/json" };
  const apiKey = process.env.WPILIB_ORCHESTRATOR_API_KEY;
  if (apiKey) headers["x-orch-key"] = apiKey;

  try {
    const res = await fetch(`${ORCH_INTERNAL.replace(/\/+$/, "")}/api/session`, {
      method: "POST",
      headers,
      body: JSON.stringify({ studentId, lessonId }),
      // Never cache a session token.
      cache: "no-store",
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: `orchestrator unreachable: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }
}
