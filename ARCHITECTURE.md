# Architecture

Status: **locked for Phase 2 (scaffold) and Phase 3 (implementation).** This document
synthesizes and reconciles the four Phase 1 design docs under `docs/drafts/`
(`web-architecture.md`, `wpilib-embed.md`, `curriculum-plan.md`, `ai-assistant.md`) into
one authoritative reference. Where the draft docs disagreed or left an open question, the
resolution is recorded here with a **Decision:** line. Treat this file, not the drafts, as
the source of truth going forward — the drafts remain useful for the detailed *why*.

---

## 1. What this is

A Next.js site for a mentor to run five live, 2-3 hour FRC (FIRST Robotics Competition)
WPILib programming lessons: lecture content, hands-on practice in a real WPILib dev
environment embedded in the page, and an AI teaching assistant students can ask for help.
Curriculum content itself lives in `docs/drafts/lessons/lesson-{1..5}.md` (Phase 1 output)
and gets ported into the app's content layer in Phase 3.

## 2. Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 15, App Router, React 19, TypeScript (strict) |
| Styling | Tailwind CSS v4 + Radix/shadcn-style headless primitives |
| Lecture/practice content | MDX (`lecture.mdx`, `practice.mdx`) + a typed `meta.ts` per lesson for structured data (agenda, objectives, exercises, AI-assistant context — see §5) |
| Client state | No global store. URL search param for lecture/practice mode; `localStorage` for progress; a small non-React pub/sub store for the embed bridge (§4.3) |
| WPILib dev environment | Per-student `code-server` sessions running as on-demand Vercel Sandbox microVMs (§4) — **decision below** |
| AI assistant | Claude Sonnet 5 via a Next.js Route Handler, streamed (§5) |

## 3. Site structure & routing

```
/                          Home
/lessons                   Lesson index (5 cards)
/lessons/[lessonId]        Single lesson page; ?mode=lecture|practice toggles view in place
```

**One route per lesson, not per mode.** A full route change would unmount/remount the
WPILib embed and the AI chat widget's state right when the mentor says "now let's write
code" — the mode switch must not tear down either embed. Lecture-mode in-page navigation
uses anchors/TOC derived from MDX headings, not further routing.

```
app/layout.tsx                         html, ThemeProvider, SiteHeader
app/lessons/layout.tsx                 lesson-index chrome
app/lessons/[lessonId]/layout.tsx      LessonLayout: agenda rail, checklist, prev/next
app/lessons/[lessonId]/page.tsx        reads ?mode=, renders Lecture/PracticePane
```

Theme: `next-themes`, class-based dark mode, manual override exposed (a classroom
projector may need to force one mode regardless of OS setting).

## 4. WPILib dev environment — full in-browser IDE (decision made)

**Decision:** built as researched in `docs/drafts/wpilib-embed.md` — **per-student
`code-server` containers**, not the lower-risk "local install + guide" fallback. This was
an explicit mentor call after weighing the tradeoff (see that doc's §3 tradeoffs table):
zero local setup and full in-browser editing/build/sim, at the cost of running real
infrastructure on class day and resting on assumptions that are not WPILib-documented.

**Revision (superseding the original VPS-orchestrator design below the line): Vercel
Sandbox, not a mentor-run VPS.** The original design (kept in git history / superseded
text further down for context) ran a small always-on orchestrator + persistent Docker
container fleet on a VPS the mentor had to provision, because Vercel's serverless
Functions can't host persistent Docker containers. **Vercel Sandbox** (GA since this was
written) removes that constraint: it boots the *same* `wpilib-lesson` container image
(now built and pushed as an OCI image to **Vercel Container Registry**, VCR — see
`infra/wpilib-container/Dockerfile`) as an on-demand, ephemeral Firecracker microVM,
directly from a Vercel Route Handler, with no separate host to provision, patch, or size
ahead of a class:

```
Student browser (anywhere on the public internet — site is a public Vercel deployment)
   └─ Next.js lesson page (Vercel)
        └─ <WpilibWorkbench lessonId studentId mode /> (iframe + WS, URLs below)
               └─ POST /api/workbench-session { studentId, lessonId }  (same-origin, Vercel Function)
                     └─ @vercel/sandbox SDK: Sandbox.getOrCreate({ name: `wpilib-<studentId>-<lessonId>`,
                        image: "wpilib-lesson:latest" (resolved against VCR for this project),
                        ports: [8080, 3300, 6080] })
                            └─ per-student Firecracker microVM, booted from the VCR image, running:
                               code-server, JDK 17, warmed GradleRIO/Maven cache,
                               wpilibsuite.vscode-wpilib + redhat.java + vscjava.vscode-java-debug +
                               vscjava.vscode-gradle (Open VSX), lesson template pre-opened,
                               HALSimWS enabled, plus the real desktop Sim GUI (Glass/ImGui) on a
                               headless Xvfb display, captured by x11vnc and served via noVNC
               ◄── { editorUrl, simUrl, halsimwsUrl, expiresAt } — sandbox.domain(port) per exposed
                   port; the route hands these straight back, the browser connects to them directly
```

Each exposed port gets its **own public HTTPS domain directly from Sandbox** (`sandbox
.domain(port)`) — there is no reverse proxy and no bearer-token-in-URL scheme to design:
the microVM boundary *is* the isolation, and the only thing worth keeping same-origin is
the Sandbox SDK credential (Vercel OIDC token / access token) itself, which
`/api/workbench-session` holds server-side and never exposes to the client. Sandboxes are
**persistent by default** (filesystem snapshotted on stop, restored on resume), so
`Sandbox.getOrCreate` with a deterministic `wpilib-<studentId>-<lessonId>` name gives each
student a resumable session across page reloads without the app tracking any state of its
own. Docker's `ENTRYPOINT`/`CMD` are **not** run for custom Sandbox images — the route
explicitly `runCommand()`s `entrypoint.sh` (detached) after create/resume.

**Revised deployment decision (still holds):** the Next.js app is a **public Vercel
deployment**. Unlike the superseded VPS design, the WPILib environment now deploys
*alongside* it as Vercel Sandbox + Container Registry — no second host, no CORS
configuration, no VPS sizing/load-testing exercise before a live class (§9, §10).

Java-only (no C++ track) — this sidesteps the one confirmed landmine: the Microsoft
C/C++ extension's license lockdown against non-Microsoft VS Code builds, which does not
apply to the Java tooling used here (verified in `docs/drafts/wpilib-embed.md` §4).

**Day-0 spike: resolved, viable with a caveat** (`docs/drafts/day0-spike-results.md`).
Every risky runtime mechanism (webview project wizard inside `code-server`, `HALSimWS`
reachable externally) is confirmed working. The caveat: the Open VSX-published WPILib
extension is stale (v2021.3.1) and its generated projects are permanently unbuildable, so
the 5 production lesson templates are hand-authored against a current, pinned GradleRIO
baseline (`infra/wpilib-container/template-base/`) rather than sourced from the
extension's wizard output — the extension is kept purely as an editing/scaffolding
convenience for students, per the spike's recommendation.

### `<WpilibWorkbench />` contract

```ts
interface WpilibWorkbenchProps {
  lessonId: string;
  studentId: string;              // or session id from auth
  mode: "editor" | "editor+sim";  // controls whether the Simulation tab renders
  onStatusChange?: (status: "queued" | "starting" | "ready" | "error") => void;
  onError?: (reason: string) => void;
  className?: string;
  style?: React.CSSProperties;
}
```

`authToken` from the pre-Sandbox design is gone: there's no orchestrator secret to keep
off the client and no bearer token embedded in a proxy URL to construct. The component
POSTs `{ studentId, lessonId }` to the same-origin `/api/workbench-session` route, which
holds the Sandbox SDK credential server-side and responds with the sandbox's own URLs:

```ts
// POST /api/workbench-session response body
type WorkbenchSessionResponse =
  | {
      status: "ready" | "starting";
      sandboxId: string;
      editorUrl: string;    // sandbox.domain(8080) — code-server
      simUrl: string;       // sandbox.domain(6080) + noVNC's vnc_lite.html query string
      halsimwsUrl: string;  // wss:// + sandbox.domain(3300) + /wpilibws
      expiresAt: number;    // epoch ms; sandbox session timeout
    }
  | { status: "error"; code: string; error: string };
```

The component owns three connections, now straight to the sandbox's own URLs rather than
through a proxy: an iframe to the code-server UI ("Editor" tab), a second iframe running
noVNC's chromeless client against the sandbox's real desktop Sim GUI ("Simulation" tab —
the actual Field2d/mechanism window, not raw telemetry text) using `simUrl` as-is, and a
separate WebSocket to `halsimwsUrl` (only drives the Simulation tab's status dot and
`WorkspaceSnapshot.lastRunState`, not rendered as a frame log). Both iframes stay mounted
once the session is `ready`; only visibility toggles between tabs, so switching tabs never
forces a VNC reconnect or loses editor state. A `202 { status: "starting" }` response means
`Sandbox.getOrCreate` resolved but code-server hasn't answered yet inside the route's own
bounded wait (see `app/api/workbench-session/route.ts`); the component polls the same
(idempotent) route until `"ready"` or a client-side retry budget elapses. Past
`expiresAt`, the component flags the session `expired` client-side and offers "resume"
(re-POSTing resumes the same persistent sandbox by name) rather than a dead iframe.

**Bridge note carried over from the original draft:** the embed should still read/write
the shared `WorkspaceSnapshot` store (§4.3 below) so the AI assistant can be told "what
does the student's code look like right now" without a direct prop coupling between the
two embed components.

```ts
// lib/workspace-store.ts — non-React pub/sub (Zustand or manual), deliberately not
// React Context, since editor keystrokes would otherwise re-render the whole lesson tree.
interface WorkspaceSnapshot {
  lessonId: string;
  activeFile?: string;
  fileContents?: Record<string, string>;
  lastRunState?: "idle" | "building" | "running" | "error" | "stopped";
  lastError?: string;
}
```

### What must happen before class (mentor-facing, updated for Vercel Sandbox)

- Build and push a current `wpilib-lesson` image to Vercel Container Registry before
  class (§9) — there's no VPS to pre-provision, but the image still needs to exist in VCR;
  a stale/missing image fails every `Sandbox.create()` call for the whole class at once.
- Confirm `vercel env pull` / the deployed project's Sandbox credentials are current
  (OIDC tokens expire after 12h locally; production/Vercel-hosted auth is automatic) — see
  `.env.local.example`.
- Concurrent-load behavior (10+ students, each getting their own Sandbox microVM) has not
  been load-tested in this environment beyond a single manually-created sandbox (§10) —
  Vercel Sandbox capacity/concurrency limits are plan-dependent; confirm the project's plan
  covers the expected classroom size before relying on it live.
- Keep the local-install fallback lesson-guide mode available for the whole class if
  Sandbox creation is failing or overloaded, or per-student if someone prefers their own
  install.

## 5. AI teaching assistant

**Model: `claude-sonnet-5`** (not Haiku — needs real code-semantics reasoning to find the
actual bug and calibrate a hint; not Opus — unnecessary cost for short-turn Q&A).

**Decision (revised from the original draft): bring-your-own-key, not a mentor-paid shared
key.** The original cost estimate (~$3-10 for a single 20-30 student classroom session,
`docs/drafts/ai-assistant.md` §2.6) assumed a private, local-only deployment with one
mentor-provisioned key and a bounded roster. Once the site is a **publicly accessible
Vercel deployment**, that model doesn't hold: traffic isn't bounded to a known roster, and
a single shared key has unbounded cost/abuse exposure. Instead, each student supplies their
own Anthropic API key from the browser (`AiAssistantPanel` settings, ⚙ icon) — stored only
in that student's own `localStorage`, sent per-request in an `x-anthropic-api-key` header,
never persisted server-side or logged. `ANTHROPIC_API_KEY` (server env var) remains
supported purely as a same-origin fallback for a mentor running this locally for their own
class and choosing to cover the cost with one shared key — a client-supplied key always
takes priority when both are present.

As an alternative some students may prefer: since the WPILib workbench is a stock
`code-server` instance, a student can also use their own GitHub Copilot (or another
Open VSX-available AI coding extension) directly inside the embedded editor, under their
own subscription — this needs no platform-side configuration, it's just available to them
like any other VS Code extension.

```
Browser (AiAssistantPanel) → POST /api/assistant { messages, lessonId, sectionId, exerciseId? }
                              header: x-anthropic-api-key (student's own key, if set)
   → Route Handler (server-only) → resolve SectionAiContext → build system prompt
   → Anthropic Messages API (streaming, using the client-supplied key if present, else
     ANTHROPIC_API_KEY) → chunks streamed straight through to the browser
```

- Neither the client-supplied key nor `ANTHROPIC_API_KEY` is ever logged or echoed back.
- Missing/invalid key is a distinct error path (`missing_api_key` / `invalid_api_key`,
  `AssistantErrorBody.code`) that reopens the settings panel client-side, rather than a
  generic "assistant unavailable" message — the fix is actionable by the student themselves.
- **Pedagogy:** concept questions answered fully; debugging help points at the real bug
  without rewriting surrounding code; practice-exercise help climbs a 5-rung hint ladder
  (clarify → name the concept → pseudocode → point to docs/taught examples → full code
  only on an explicit, informed ask) — see `docs/drafts/ai-assistant.md` §1 for the full
  system prompt.
- **Context scoping is a hard boundary, not a prompt instruction:** the client sends only
  `lessonId`/`sectionId`/`exerciseId`; the server resolves a `SectionAiContext` object and
  only ever includes concepts/snippets *already taught up to that point* — this is what
  stops the assistant spoiling later lessons, and it must stay a data-scoping property, not
  something enforced purely by prompt wording.

```ts
// The seam the curriculum content owns — populate this per lesson section.
type SectionAiContext = {
  sectionType: "reading" | "demo" | "exercise";
  taughtConcepts: string[];
  taughtSnippetSummaries?: string[];   // 1-line descriptions, never full code
  exerciseSummary?: string;
  docsLinks?: string[];
};
```

```ts
interface AiAssistantPanelProps {
  lessonId: string;
  sectionId: string;
  exerciseId?: string;
  suggestionChips?: { label: string; prompt: string }[];
  defaultOpen?: boolean;
  currentEditorContent?: string;   // deferred to v2 — do not wire on every keystroke
  onEvent?: (event: { type: string; [key: string]: unknown }) => void;
}
```

`POST /api/assistant` streams plain text on success; on a pre-stream failure returns JSON
`{ error: string; code?: "missing_context" | "upstream_error" | "rate_limited" }` with
`400`/`429`/`500` as appropriate. Full reference implementation (throwaway, not
production) at `docs/drafts/ai-assistant-prototype/`.

**Open item carried from the draft:** `lessonId`/`sectionId` naming must match whatever
the content layer (§6) actually uses — confirm when Phase 3 content structure is ported
from `docs/drafts/lessons/`.

## 6. Content layer

```
content/lessons/
  01-wpilib-structure/       lecture.mdx, practice.mdx, meta.ts
  02-closed-loop-control/
  03-io-hal-architecture/
  04-autonomous-path-planning/
  05-vision-pose-estimation/
```

`meta.ts` per lesson carries: title, objectives, timed agenda segments (`{label, minutes,
type}`), exercise references, and per-section `SectionAiContext` data (§5). Source content
for all 5 lessons (full lecture scripts, timed agendas, exercises, verified reference
links) already exists in `docs/drafts/lessons/lesson-{1..5}.md` — porting this into
MDX + `meta.ts` is Phase 3 work per lesson, not new authoring.

## 7. Component inventory

- **Layout/chrome:** `SiteHeader`, `LessonLayout`, `ModeSwitcher`
- **Mentor pacing tools:** `AgendaTimer` (elapsed/remaining per segment, over-time flag,
  presenter mode), `ProgressChecklist` (localStorage-backed, read-only projector variant)
- **Content primitives (MDX components):** `CodeBlock` (Java + shell, copy button, diff
  highlighting for Lesson 3's IO refactor), `Callout` (`info`/`warning`/`tip`/`exercise`),
  `Diagram` (static SVG/PNG in `public/diagrams/` — not diagram-as-code), `LessonToc`
- **Embeds:** `WpilibWorkbench` (§4), `AiAssistantPanel` (§5) — thin containers; the host
  page controls sizing only

## 8. Folder structure

```
app/                app router pages/layouts, incl. app/api/workbench-session (§4)
components/         layout/ lesson/ content/ embeds/ ui/
content/lessons/    MDX + meta.ts per lesson (see §6)
lib/                types.ts, workspace-store.ts, progress-store.ts, lessons.ts
public/             diagrams/, images/
infra/
  wpilib-container/      production `wpilib-lesson` image + lesson templates, pushed to
                          Vercel Container Registry — see its Dockerfile (§4, §9)
  wpilib-spike/          Day-0 spike scripts/Dockerfile (throwaway, kept for reuse)
docs/
  drafts/            Phase 1 design docs (source of truth for the *why*; this file for the *what*)
```

There is no `services/wpilib-orchestrator/` anymore — Vercel Sandbox (§4) replaced the
separate Node orchestrator service and the VPS it ran on; `app/api/workbench-session` is
the entire "backend" for the WPILib embed now, and it ships as part of the normal Next.js
app on Vercel.

## 9. Deployment

**Revised from the original draft** (see §4/§5 decision notes): the site is a **public
Vercel deployment**, not a local-only tool — and, as of the Vercel Sandbox migration (§4),
a **single-deployment** one: there is no second host to provision.

- **Next.js app → Vercel.** Lesson content, the AI assistant route handler
  (`/api/assistant`), the WPILib session route (`/api/workbench-session`), and the
  `WpilibWorkbench`/`AiAssistantPanel` UI all ship as the normal Vercel deployment. Do not
  statically export (`next export`) — both route handlers need a real server runtime.
  `ANTHROPIC_API_KEY` is optional in this environment (BYOK is the default, §5).
- **WPILib dev environment → Vercel Sandbox + Vercel Container Registry**, not a
  mentor-run VPS. Push `infra/wpilib-container`'s image to VCR (see that Dockerfile's
  header comment for the exact `docker buildx` command — zstd compression, `linux/amd64`,
  and note VCR's 500 MB-per-compressed-layer limit, which is why that Dockerfile is a
  multi-stage build rather than one flat `docker build`). `app/api/workbench-session`
  authenticates to the Sandbox SDK automatically when deployed on Vercel (OIDC); no
  reverse proxy, no TLS termination to configure, no CORS to open up, no separate host to
  patch or size ahead of a class. Expected load: **10+ concurrent students**, each getting
  their own Sandbox microVM — see `.env.local.example` for `WPILIB_SANDBOX_VCPUS` /
  `WPILIB_SANDBOX_TIMEOUT_MS`, and confirm the Vercel plan's Sandbox concurrency/usage
  limits cover the expected classroom size (not yet load-tested here, §10).
- Keep the local-install fallback lesson-guide mode available regardless — if Sandbox
  creation is failing or overloaded, students should still be able to follow along with a
  locally installed WPILib toolchain.

## 10. Open items to confirm during Phase 3

1. ~~Day-0 spike result~~ — **resolved**: viable, with the caveat that lesson templates
   must be hand-authored against current GradleRIO rather than the Open VSX extension's
   wizard output (`docs/drafts/day0-spike-results.md`).
2. Exact `lessonId`/`sectionId` values, once lesson content is ported into `content/lessons/`.
3. Whether `CodeBlock`'s syntax highlighter/theme should be shared with whatever the
   WPILib embed's editor uses, for visual consistency (flagged by the AI assistant draft).
4. **Sandbox concurrency at classroom scale** — the Vercel Sandbox migration (§4/§9) was
   verified end-to-end for a *single* sandbox (create → code-server responds →
   stop/resume), not 10+ concurrent ones. Vercel Sandbox concurrency/usage limits are
   plan-dependent; confirm the deployed project's plan against expected classroom size
   before relying on it live. This replaces the old "VPS sizing" open item — there's no
   VPS left to size, but the underlying question (does this hold up at real classroom
   concurrency) is still open.
5. **Access control for the public deployment** — currently: AI assistant is BYOK (no
   platform-side cost exposure), and the workbench relies on Vercel Sandbox's own
   per-project limits plus `WPILIB_SANDBOX_VCPUS`/`WPILIB_SANDBOX_TIMEOUT_MS` to bound
   sandbox-spinning abuse. No login/account system exists, and `/api/workbench-session`
   does not itself rate-limit distinct `studentId`s. If abuse becomes a problem in
   practice, revisit toward a shared class code or real auth (flagged, not yet needed as
   of this writing).
6. **`infra/wpilib-container/Dockerfile`'s multi-stage/partition-gradle-cache.sh split**
   (§9) bin-packs the warmed `~/.gradle` cache into `NUM_BINS=32` fixed COPY layers
   (64 MiB cap each) so no single layer exceeds VCR's 500 MB compressed-layer cap. The
   cap is set well below 500 MB, not just under it: pushing from this environment hit
   real intermittent mid-upload connection resets (both plain `docker push` and `crane
   push` through the documented flaky international proxy), and smaller/faster individual
   blob uploads finish inside one reliable connection window far more reliably than a
   200-400 MB one does — that, not the 500 MB registry limit itself, is what drove 64 MiB.
   A future dependency bump that meaningfully grows the cache, or a more reliable push
   path, could justify raising `NUM_BINS`/lowering the per-bin count again (both the
   script and the Dockerfile's `runtime` stage COPY list need to move together).
