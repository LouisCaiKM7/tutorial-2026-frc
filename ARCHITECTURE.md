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
Student browser
   └─ Next.js lesson page
        └─ <WpilibWorkbench lessonId studentId mode /> (iframe + WS)
               └─ Orchestrator service (separate small Node service, NOT part of the Next.js app)
                     ├─ issues short-lived auth tokens, tracks (studentId, lessonId) → container
                     ├─ reverse-proxies iframe traffic to the student's code-server container
                     └─ reverse-proxies a WebSocket to that container's HALSimWS port
                            └─ per-student container: code-server, JDK 17, warmed GradleRIO/Maven
                               cache, wpilibsuite.vscode-wpilib + redhat.java +
                               vscjava.vscode-java-debug + vscjava.vscode-gradle (Open VSX),
                               lesson template pre-opened, HALSimWS enabled, headless sim
```

Java-only (no C++ track) — this sidesteps the one confirmed landmine: the Microsoft
C/C++ extension's license lockdown against non-Microsoft VS Code builds, which does not
apply to the Java tooling used here (verified in `docs/drafts/wpilib-embed.md` §4).

**Gating requirement — do not start building the orchestrator/image before this passes:**
the Day-0 spike (`docs/drafts/wpilib-embed.md` §6.1 / tracked as project task "Day-0
spike") must confirm the WPILib extension's project-creation wizard actually renders and
works inside `code-server`, and that `HALSimWS` is reachable from outside the container.
If the spike comes back "not viable" or "viable with material caveats," this section must
be revisited (the fallback in the draft doc — local install + in-page guide — remains the
documented Plan B) before Phase 3 coding on this feature proceeds.

### `<WpilibWorkbench />` contract

```ts
interface WpilibWorkbenchProps {
  lessonId: string;
  studentId: string;              // or session id from auth
  mode: "editor" | "editor+sim";  // controls whether the telemetry panel renders
  authToken?: string;             // short-lived, backend-issued — never a bare guessable session id
  onStatusChange?: (status: "queued" | "starting" | "ready" | "error") => void;
  onError?: (reason: string) => void;
  className?: string;
  style?: React.CSSProperties;
}
```

The component owns two connections: the iframe (code-server UI) and a separate WebSocket
(HALSimWS telemetry via the orchestrator's proxy) — these are not the same channel.
Reconnect affordance required for idle-timeout container reclamation ("session expired,
click to resume"), not a dead iframe.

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

### What must happen before class (mentor-facing, from the research doc)

- Pre-pull/build the container image on the host that will run the orchestrator —
  classroom-local machine strongly preferred over a cloud VM (removes WAN dependency
  during the live session).
- Load-test with the actual expected student count — RAM/CPU per concurrent
  `code-server` + Gradle session is not yet benchmarked.
- Keep the local-install fallback lesson-guide mode available for the whole class if
  infra fails, or per-student if someone prefers their own install.

## 5. AI teaching assistant

**Model: `claude-sonnet-5`** (not Haiku — needs real code-semantics reasoning to find the
actual bug and calibrate a hint; not Opus — unnecessary cost for short-turn Q&A). Estimated
cost for a 20-30 student, 2-3hr class: **~$3-10**, worst case ~$25-30 (see
`docs/drafts/ai-assistant.md` §2.6 for the full breakdown).

```
Browser (AiAssistantPanel) → POST /api/assistant { messages, lessonId, sectionId, exerciseId? }
   → Route Handler (server-only) → resolve SectionAiContext → build system prompt
   → Anthropic Messages API (streaming) → chunks streamed straight through to the browser
```

- `ANTHROPIC_API_KEY` is read only inside the route handler (`process.env`), never sent to
  the client.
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

Still local-first for the Next.js app itself (`git clone && npm install && npm run dev`,
one instance per student's laptop for the practice portion — flagged as an assumption in
the original draft, now effectively confirmed since the container-fleet decision requires
the *opposite* for the WPILib embed specifically: **one shared orchestrator + container
host, reachable by every student's browser on the classroom LAN**, most likely the
mentor's machine or a machine physically in the room (to avoid WAN dependency during the
live session). Do not statically export the Next.js app (`next export`) — the AI
assistant route handler needs a real Node server regardless.

## 10. Open items to confirm during Phase 3

1. Day-0 spike result (task tracked separately) — gates §4 before orchestrator build-out.
2. Exact `lessonId`/`sectionId` values, once lesson content is ported into `content/lessons/`.
3. Whether `CodeBlock`'s syntax highlighter/theme should be shared with whatever the
   WPILib embed's editor uses, for visual consistency (flagged by the AI assistant draft).
