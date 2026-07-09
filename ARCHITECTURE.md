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
| WPILib dev environment | Per-student `code-server` containers + a small orchestrator service (§4) — **decision below** |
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

**This changes the "no backend" assumption in the original web-architecture draft.** The
project now includes a second, non-Next.js service:

```
Student browser (anywhere on the public internet — site is a public Vercel deployment)
   └─ Next.js lesson page (Vercel)
        └─ <WpilibWorkbench lessonId studentId mode /> (iframe + WS)
               │  base URL from NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL
               └─ Orchestrator service (separate small Node service, NOT part of the Next.js
                  app, NOT deployable to Vercel — runs on the mentor's own VPS, since it must
                  hold persistent Docker containers) reachable over public HTTPS
                     ├─ issues short-lived auth tokens, tracks (studentId, lessonId) → container
                     ├─ reverse-proxies iframe traffic to the student's code-server container
                     ├─ reverse-proxies a WebSocket to that container's HALSimWS port
                     └─ reverse-proxies the container's noVNC (Sim GUI) port, HTTP + WS
                            └─ per-student container: code-server, JDK 17, warmed GradleRIO/Maven
                               cache, wpilibsuite.vscode-wpilib + redhat.java +
                               vscjava.vscode-java-debug + vscjava.vscode-gradle (Open VSX),
                               lesson template pre-opened, HALSimWS enabled, plus the real
                               desktop Sim GUI (Glass/ImGui) on a headless Xvfb display,
                               captured by x11vnc and served to the browser via noVNC
```

**Revised deployment decision:** the Next.js app is a **public Vercel deployment**, not
run locally on a classroom machine as the original draft assumed. Since Vercel is
serverless and cannot host persistent Docker containers, the orchestrator + container fleet
runs separately on **the mentor's own VPS**, reachable over the public internet (not a
classroom LAN) at a URL configured via `NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL`. Expected
scale: **10+ concurrent students** sharing that one VPS's container fleet — the
orchestrator must be sized and rate-limited for that (see
`services/wpilib-orchestrator/README.md` for sizing guidance), and, because the
orchestrator is now reachable by anyone who finds the URL rather than just people in a
physical classroom, auth/token validation and per-token concurrency caps are load-bearing,
not a nice-to-have. CORS on the orchestrator must allow the Vercel deployment's origin.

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
  authToken?: string;             // short-lived, backend-issued — never a bare guessable session id
  onStatusChange?: (status: "queued" | "starting" | "ready" | "error") => void;
  onError?: (reason: string) => void;
  className?: string;
  style?: React.CSSProperties;
}
```

The component owns three connections via the orchestrator's proxy: an iframe to the
code-server UI ("Editor" tab), a second iframe running noVNC's chromeless client against
the container's real desktop Sim GUI ("Simulation" tab — the actual Field2d/mechanism
window, not raw telemetry text), and a separate WebSocket to HALSimWS (only drives the
Simulation tab's status dot and `WorkspaceSnapshot.lastRunState`, no longer rendered as a
frame log). Both iframes stay mounted once the session is `ready`; only visibility toggles
between tabs, so switching tabs never forces a VNC reconnect or loses editor state.
Reconnect affordance required for idle-timeout container reclamation ("session expired,
click to resume"), not a dead iframe.

The orchestrator's proxy contract for the Sim GUI channel: `GET /vnc/<token>(/path)?` →
container's noVNC HTTP port, prefix stripped; `WS /vnc/<token>/websockify` → the same
container port's websocket tunnel (path-agnostic; websockify doesn't route on it). The
component builds this URL itself from the token (`/vnc/<token>/vnc_lite.html?autoconnect=
true&resize=scale&reconnect=true&path=<urlencoded vnc/<token>/websockify>`) rather than
receiving it from the session-creation response — same pattern as `halsimwsPath` today.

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

### What must happen before class (mentor-facing, updated for the VPS/public deployment)

- Pre-pull/build the container image on the VPS that runs the orchestrator (§9) — this
  replaces the original draft's "classroom-local machine" assumption now that the site is
  publicly deployed; the VPS is reachable over the public internet, not a LAN, so its own
  network reliability/bandwidth is now what matters instead of a WAN dependency.
- Size the VPS to the expected concurrent load (10+ students, §9) — RAM/CPU per
  concurrent `code-server` + Gradle session is not yet benchmarked, only estimated from the
  Day-0 spike's single-session numbers (`docs/drafts/day0-spike-results.md` §6).
- Keep the local-install fallback lesson-guide mode available for the whole class if
  the VPS/orchestrator is unreachable or overloaded, or per-student if someone prefers
  their own install.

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
app/                app router pages/layouts
components/         layout/ lesson/ content/ embeds/ ui/
content/lessons/    MDX + meta.ts per lesson (see §6)
lib/                types.ts, workspace-store.ts, progress-store.ts, lessons.ts
public/             diagrams/, images/
services/
  wpilib-orchestrator/   the separate Node service from §4 — NOT part of the Next.js app
infra/
  wpilib-spike/          Day-0 spike scripts/Dockerfile (throwaway, kept for reuse)
docs/
  drafts/            Phase 1 design docs (source of truth for the *why*; this file for the *what*)
```

## 9. Deployment

**Revised from the original draft** (see §4/§5 decision notes): the site is a **public
Vercel deployment**, not a local-only tool.

- **Next.js app → Vercel.** Lesson content, the AI assistant route handler
  (`/api/assistant`), and the `WpilibWorkbench`/`AiAssistantPanel` UI all ship as the
  normal Vercel deployment. Do not statically export (`next export`) — the assistant route
  needs a real server runtime. `ANTHROPIC_API_KEY` is optional in this environment (BYOK is
  the default, §5); `NEXT_PUBLIC_WPILIB_ORCHESTRATOR_URL` must be set to the orchestrator's
  public URL (below).
- **WPILib orchestrator + container fleet → the mentor's own VPS**, not Vercel. This is the
  one piece that cannot be serverless: it holds persistent per-student Docker containers.
  Run it on a VPS the mentor controls, in front of a reverse proxy (Caddy/nginx) doing TLS
  termination (Let's Encrypt), with CORS configured to allow the Vercel deployment's
  origin. Expected load: **10+ concurrent students** — see
  `services/wpilib-orchestrator/README.md` for the concurrency cap / VPS sizing guidance.
  Because this host is now reachable from the public internet rather than a trusted
  classroom LAN, its auth-token validation and per-token container-start limits are a hard
  requirement, not a nice-to-have.
- Keep the local-install fallback lesson-guide mode available regardless — if the VPS is
  unreachable or overloaded, students should still be able to follow along with a locally
  installed WPILib toolchain.

## 10. Open items to confirm during Phase 3

1. ~~Day-0 spike result~~ — **resolved**: viable, with the caveat that lesson templates
   must be hand-authored against current GradleRIO rather than the Open VSX extension's
   wizard output (`docs/drafts/day0-spike-results.md`).
2. Exact `lessonId`/`sectionId` values, once lesson content is ported into `content/lessons/`.
3. Whether `CodeBlock`'s syntax highlighter/theme should be shared with whatever the
   WPILib embed's editor uses, for visual consistency (flagged by the AI assistant draft).
4. **VPS sizing** — the Day-0 spike measured only a single cold session; real concurrent
   RAM/CPU headroom for 10+ simultaneous `code-server` + Gradle sessions on one VPS is not
   yet load-tested (no multi-container environment available during Phase 3 build-out).
   Mentor should load-test with the real target VPS before relying on it for a live class.
5. **Access control for the public deployment** — currently: AI assistant is BYOK (no
   platform-side cost exposure), and the workbench relies on the orchestrator's
   auth-token + per-token concurrency caps to bound container-spinning abuse. No login/
   account system exists. If abuse becomes a problem in practice, revisit toward a shared
   class code or real auth (flagged, not yet needed as of this writing).
