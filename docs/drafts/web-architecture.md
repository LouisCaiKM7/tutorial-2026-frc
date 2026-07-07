# Web Structure Design — Draft

**Author:** Web Structure Design Agent
**Status:** Draft input for the coordinating agent's final `ARCHITECTURE.md`. Not authoritative on its own.
**Scope:** Next.js site architecture only. Lesson curriculum content is owned by the Course Coordinator Agent. The *implementation* of the embedded WPILib dev environment and the AI chat assistant are owned by two other specialist agents — this doc defines the **integration contracts** they build against, not their internals.

---

## 1. Recommended stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 15, App Router**, React 19 | Latest stable; App Router's nested layouts map naturally onto "lesson layout wraps lecture/practice views wraps embeds." Server Components keep long-form MDX lecture content cheap to render; embeds/interactive bits opt into `"use client"`. |
| Language | TypeScript, strict mode | Shared prop-contract types (Section 5) are the seam between three agents' work — strict types catch drift early. |
| Styling | Tailwind CSS (v4) + a small headless primitive set (Radix UI or shadcn/ui conventions) | Fast to build lesson-page chrome (callouts, tabs, timers) without a heavy design system. `dark:` variants give theme support almost for free. |
| Content strategy | **Hybrid: MDX for prose+code+narrative, plain TS/JSON for structured metadata** | See rationale below. |
| State management | **None global for v1.** React state + URL search params for UI mode; a small localStorage-backed store for progress/timer; a lightweight pub/sub (not React Context) for the high-frequency embed bridge. | No auth, no backend, no multi-user sync needed — this runs as a local dev server per machine. Avoid Redux/Zustand-as-default; only added where re-render cost matters (Section 5.3). |
| Package manager / runtime | Node LTS, npm (or pnpm if the team already standardizes on it) | No opinion strongly held here; flag for the General Coding Agent to match whatever the team uses elsewhere. |

### Content strategy rationale

Lecture content is long-form: headings, paragraphs, embedded code snippets with syntax highlighting, diagrams, and "callout" boxes (tips/warnings/exercises) — this is exactly MDX's sweet spot, and it lets whoever writes curriculum content (the Course Coordinator Agent, or the mentor directly) author in Markdown and drop in custom components (`<Callout>`, `<CodeBlock>`, `<Diagram>`) inline without touching React.

But things like **agenda/timing segments, exercise references, prerequisite links, and per-lesson objectives** are structured data that the `AgendaTimer` and `ProgressChecklist` components need to consume programmatically — those live in a co-located `meta.ts` per lesson (typed against a shared `LessonMeta` interface), not buried in MDX frontmatter. This avoids parsing frontmatter YAML for anything the UI needs to branch on.

Net: each lesson folder has `lecture.mdx`, `practice.mdx`, and `meta.ts`. Native Next.js App Router MDX support (`@next/mdx` + `mdx-components.tsx` for the custom component map) is sufficient — no CMS needed for v1.

### State management detail

- **No global app state library for v1.** This is a local, single-user-per-machine tool with no accounts.
- **Progress tracking:** a simple `localStorage`-backed store (see `lib/progress-store.ts` in Section 6) tracking checklist completion and last-visited lesson/mode per browser profile. Nice-to-have, not blocking — ship v1 without it if time-constrained, the data shape is additive.
- **Lecture/Practice mode + active tab:** kept in the URL (`?mode=lecture|practice`) via `useSearchParams`/`router.replace`, not component state — this makes state survive refreshes and is shareable/bookmarkable, and critically, does **not** force a route change (see Section 3) so embedded iframes/editors aren't remounted when the mentor flips modes.
- **Cross-embed workspace bridge:** intentionally *not* React Context (a naive Context would re-render the whole subtree on every keystroke from the code editor). See Section 5.3.

---

## 2. Site structure / routing

```
/                          Home (what this is, for whom, link to lesson index)
/lessons                   Lesson index (5 cards: title, summary, duration, prerequisites)
/lessons/[lessonId]        Single lesson page, mode toggled via ?mode=lecture|practice
```

**Decision: one route per lesson, not one route per lecture/practice sub-page.** Reasons:
- The WPILib env embed and AI chat widget are expensive to mount (iframe/editor boot, possibly a local sim process, chat session state). A full route change (`/lessons/1/lecture` → `/lessons/1/practice`) would unmount/remount the lesson layout's children by default and lose that state right when the mentor transitions "ok, now let's write some code."
- A single page with an in-page mode switcher (segmented control, persisted to the URL) can keep the embed containers alive across the switch (e.g., practice embed pre-mounted but visually hidden during lecture mode, or lazily mounted on first switch to practice and kept alive thereafter).
- Lecture content still benefits from **in-page sections/anchors** (table of contents derived from MDX headings) rather than further route-splitting — mentors jump around during a live session; anchors + scroll-into-view are cheaper than routing.

Layout nesting:

```
app/layout.tsx                 — <html>, ThemeProvider, SiteHeader (nav + theme toggle)
app/lessons/layout.tsx         — lesson-index chrome (breadcrumb, list of 5)
app/lessons/[lessonId]/layout.tsx
                                — LessonLayout: agenda/timer rail, progress checklist,
                                  prev/next lesson nav — persists across mode switch
app/lessons/[lessonId]/page.tsx
                                — reads ?mode=, renders LecturePane or PracticePane
```

**Theme:** `next-themes`, class-based dark mode via Tailwind `dark:` variant, toggle in `SiteHeader`. Default to system preference; a live-session room's projector may want to force light or dark — expose a manual override, don't rely on OS-only detection.

---

## 3. Component architecture

Grouped by responsibility:

**Layout / chrome**
- `SiteHeader` — logo/title, lesson index link, theme toggle.
- `LessonLayout` — wraps a lesson's page; hosts `AgendaTimer` + `ProgressChecklist` in a persistent side rail (collapsible on small/projector-unfriendly screens), `LessonNav` (prev/next), and the `ModeSwitcher`.
- `ModeSwitcher` — segmented control (Lecture / Practice), writes to the URL search param, does not unmount either pane's embed containers (see Section 2).

**Mentor pacing tools**
- `AgendaTimer` — configured from each lesson's `meta.ts` (`agenda: {label, minutes}[]`). Shows elapsed/remaining per segment and total, start/pause/reset, visually flags when a segment is running over. Should support a "presenter" enlarged/floating mode since the mentor may want it visible while screen-sharing just the content pane.
- `ProgressChecklist` — per-lesson list of objectives/exercises (from `meta.ts`), checkbox state persisted via `lib/progress-store.ts`. Read-only display option for projector view (hide the checkbox affordance, just show state) vs interactive for student's own machine.

**Content primitives (used inside MDX via the custom component map)**
- `CodeBlock` — syntax-highlighted (Java/WPILib-flavored; also needs to render shell commands like `./gradlew deploy`), copy button, optional filename/label, optional diff highlighting for "before/after" refactors (relevant for Lesson 3's IO-layer restructuring).
- `Callout` — variants: `info`, `warning`, `tip`, `exercise`. The `exercise` variant is worth calling out specifically for the Course Coordinator Agent — it's the natural place to link/scroll to the practice pane for a given task.
- `Diagram` — for architecture diagrams (subsystem/command graphs, IO-layer box diagrams for Lesson 3). Recommend static SVG/PNG assets in `public/diagrams/` authored by the content team rather than in-browser diagram-as-code (Mermaid etc.) — simpler, and these diagrams are conceptual/hand-drawn-style, not data-driven.
- `LessonToc` — auto-generated from MDX heading nodes for in-page jump nav.

**Embed containers (thin wrappers — see Section 4 for the actual contracts)**
- `WPILibEnvEmbed` — sizing/layout container only; delegates all real behavior to the other agent's implementation behind the props contract.
- `AIChatWidget` — same, floating/docked/sidebar container.

**UI primitives** (`components/ui/`) — button, tabs, dialog, tooltip, collapsible — whatever a Radix/shadcn-style base needs; not enumerated here, the General Coding Agent can pull these in as needed during scaffolding.

---

## 4. Integration contracts

Both other specialist agents should be able to implement their component fully against the prop interface below without reading the rest of this document. Treat these as the stable seam; internals (iframe vs. embedded language server vs. WebSocket-driven terminal, whatever the chat backend is) are entirely up to them.

### 4.1 WPILib Dev Environment embed

```tsx
// lib/types.ts
export type WPILibEnvMode = "sim" | "deploy" | "readonly";
export type WPILibRunState = "idle" | "building" | "running" | "error" | "stopped";

export interface WPILibEnvProps {
  /** Identifies which lesson this instance belongs to — used for logging/scoping, not layout. */
  lessonId: string;
  /** Which starter exercise/project to load, keyed from the lesson's meta.ts `exercises[]`. */
  exerciseId?: string;
  /** How the embed should behave: run against simulator, allow robot deploy, or view-only (e.g. lecture-mode code walk-through). */
  mode: WPILibEnvMode;
  /** Called once the embed has finished booting and is interactive. */
  onReady?: () => void;
  /** Called on build/run state transitions — lets ProgressChecklist / AgendaTimer react (e.g., auto-check "ran first build" once `running` is observed). */
  onRunStateChange?: (state: WPILibRunState) => void;
  /** Called on save/meaningful edit — payload shape is the implementing agent's choice, but must be JSON-serializable for logging. */
  onFileChange?: (files: Record<string, string>) => void;
  /** Layout only — host page controls sizing, embed fills it. */
  className?: string;
  style?: React.CSSProperties;
}
```

Container contract: the host page (`PracticePane`) renders `<WPILibEnvEmbed {...props} />` inside a fixed-aspect/flex region it controls; the embed component must render to 100%/100% of its parent and manage its own internal scrolling/resizing. No assumption is made about iframe vs. native React — that's fully the other agent's call.

**Bridge note:** the embed should also *read from* (not just emit into) the shared workspace store described in 4.3, so the AI chat widget can ask "what does the student's code currently look like" without a direct prop dependency between the two embed components.

### 4.2 AI Coding Assistant chat widget

```tsx
export type ChatContextMode = "lecture" | "practice";
export type ChatPosition = "sidebar" | "floating" | "docked-bottom";

export interface AIChatWidgetProps {
  lessonId: string;
  contextMode: ChatContextMode;
  /** Lesson-authored hints to bias the assistant, e.g. ["PID tuning", "IO layer pattern"] — from meta.ts. */
  topicHints?: string[];
  /** Where the host page wants it rendered; widget owns its own internal layout at that position. */
  position: ChatPosition;
  /** Optional callback for analytics/progress hooks — fires per message, payload shape owned by the chat agent. */
  onMessage?: (message: { role: "user" | "assistant"; content: string }) => void;
  className?: string;
}
```

The chat widget does not receive the student's code as a prop directly — it should pull current-file/error-state from the shared workspace store (4.3) when it needs code context, the same store the WPILib embed writes into. This avoids the two embed agents needing to coordinate a direct prop-passing relationship or agree on when to re-render each other.

### 4.3 Shared workspace bridge (the seam between the two embeds)

Since both embeds may need each other's live state (chat wants "what's the current code / last error" for context-aware help; the WPILib env might eventually want to accept a "insert this snippet" action from chat), propose a small **non-React pub/sub store** (e.g. a tiny custom event-emitter or Zustand store *without* the React-Context re-render cost) that both sides read/write against a fixed shape:

```ts
// lib/workspace-store.ts
export interface WorkspaceSnapshot {
  lessonId: string;
  activeFile?: string;
  fileContents?: Record<string, string>;
  lastRunState?: WPILibRunState;
  lastError?: string;
}

// subscribe/getSnapshot/update — Zustand or a manual pub/sub, deliberately NOT React Context,
// because editor keystrokes would otherwise re-render the whole lesson tree.
```

Both agents implement against `WorkspaceSnapshot`'s shape; neither needs to import the other's component. This is the key decision I want the coordinating agent to lock in early, since it's the one place the two other agents' work actually touches.

---

## 5. Folder structure

```
app/
  layout.tsx                     root layout: <html>, ThemeProvider, SiteHeader
  page.tsx                       home
  globals.css
  lessons/
    layout.tsx                   lesson-index chrome
    page.tsx                     lesson index (cards for all 5 lessons)
    [lessonId]/
      layout.tsx                 LessonLayout: agenda rail, checklist, prev/next
      page.tsx                   reads ?mode=, renders Lecture/PracticePane
      mdx-components.tsx         custom MDX component map (Callout, CodeBlock, Diagram)

components/
  layout/
    SiteHeader.tsx
    ThemeToggle.tsx
    LessonLayout.tsx
    ModeSwitcher.tsx
  lesson/
    AgendaTimer.tsx
    ProgressChecklist.tsx
    LessonToc.tsx
    LessonNav.tsx
  content/
    CodeBlock.tsx
    Callout.tsx
    Diagram.tsx
  embeds/
    WPILibEnvEmbed.tsx            thin container, implements contract in 4.1
    AIChatWidget.tsx               thin container, implements contract in 4.2
  ui/                              button, tabs, dialog, tooltip, etc.

content/
  lessons/
    01-wpilib-structure/
      lecture.mdx
      practice.mdx
      meta.ts                     LessonMeta: title, objectives, agenda[], exercises[]
    02-closed-loop-control/
    03-io-hal-architecture/
    04-autonomous-vision/
    05-advanced-patterns/

lib/
  types.ts                        LessonMeta, WPILibEnvProps, AIChatWidgetProps, WorkspaceSnapshot
  workspace-store.ts               shared embed bridge (4.3)
  progress-store.ts                localStorage progress/checklist persistence
  lessons.ts                       lesson registry helpers (getLessonMeta, listLessons)

public/
  diagrams/
  images/

docs/
  drafts/                         (this file, and siblings from other specialist agents)
```

---

## 6. Deployment considerations

This is a **local-first tool**, not a hosted product for v1:

- Runs as `next dev` (or `next start` after a `next build`) on the mentor's machine during the live session, and most likely **also independently on each student's own laptop** for the hands-on practice portion (each student needs their own WPILib env instance to write/run/deploy code) — flag this assumption to the coordinating agent to confirm with the mentor, since it affects whether `next dev` needs to bind `0.0.0.0` for LAN access vs. every student running their own local copy.
- Because of that, **avoid anything requiring a persistent cloud backend, auth, or a database** — keeps `git clone && npm install && npm run dev` as the entire setup story for a room full of students' laptops (mixed Windows/macOS, per FRC team norms).
- Do not statically export (`next export`) — the embeds are inherently interactive/client-driven and some may need a real Node server (e.g., if the WPILib env or chat agent needs a server-side proxy/websocket relay running alongside Next.js). Standard Next.js server mode keeps that door open without committing to it.
- API keys (for the AI chat backend) belong in `.env.local`, never committed — the chat agent's concern, noted here only so the folder/deploy story doesn't contradict it.
- No CI/cloud hosting design included here per the task scope — out of bounds for this pass.

---

## 7. Open questions for the coordinating agent

1. Confirm the "one Next.js instance per student's laptop" assumption in Section 6 — it affects whether progress/localStorage-per-browser is sufficient or whether some lightweight shared/mentor-visible aggregation is wanted later (explicitly out of scope for v1 here).
2. Confirm the WPILib embed agent is fine building against a plain-props React contract (Section 4.1) regardless of whether their implementation is iframe-based or not.
3. Confirm the AI chat agent is fine reading code context from the shared `workspace-store` (Section 4.3) rather than receiving it as a direct prop, since that's the one cross-agent coupling point in this design.
