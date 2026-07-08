import type { CSSProperties } from "react";

/**
 * Shared types for the FRC WPILib Tutorial app.
 *
 * These mirror the integration contracts fixed in ARCHITECTURE.md §4/§5/§6. Do not change
 * the shapes here without updating ARCHITECTURE.md in the same change (see CLAUDE.md
 * "Integration contracts").
 */

// ---------------------------------------------------------------------------
// §6 Content layer — lesson metadata
// ---------------------------------------------------------------------------

/** How a lesson's live session time is allocated, per ARCHITECTURE.md §6 / curriculum-plan.md §5. */
export type AgendaSegmentType = "lecture" | "demo" | "hands-on" | "break";

export interface AgendaSegment {
  id: string;
  label: string;
  /** Duration of this segment in minutes. */
  minutes: number;
  type: AgendaSegmentType;
}

export interface ExerciseRef {
  id: string;
  title: string;
  summary: string;
}

/**
 * The seam the curriculum content owns (ARCHITECTURE.md §5) — populated per lesson
 * section so the AI assistant route handler can scope its context to concepts already
 * taught up to that point. Missing/partial data must degrade gracefully, never hard-fail
 * (see CLAUDE.md).
 */
export interface SectionAiContext {
  sectionType: "reading" | "demo" | "exercise";
  taughtConcepts: string[];
  /** 1-line descriptions, never full code. */
  taughtSnippetSummaries?: string[];
  exerciseSummary?: string;
  docsLinks?: string[];
}

/** A named, addressable section within a lesson's lecture or practice content. */
export interface LessonSection {
  id: string;
  title: string;
  /** Which pane (lecture/practice) this section lives in. */
  mode: "lecture" | "practice";
  aiContext: SectionAiContext;
}

/** Per-lesson metadata — the shape every `content/lessons/<id>/meta.ts` must export as `meta`. */
export interface LessonMeta {
  /** Matches the folder slug under content/lessons/, e.g. "01-wpilib-structure". */
  id: string;
  /** 1-5. */
  number: number;
  title: string;
  /** One paragraph, plain language — what this lesson covers and why it matters. */
  summary: string;
  objectives: string[];
  /** Explicitly named prerequisites from prior lessons, e.g. "Lesson 1 - Subsystems". */
  prerequisites: string[];
  /** Sum of all agenda segment minutes; stated explicitly in curriculum-plan.md per lesson. */
  totalMinutes: number;
  agenda: AgendaSegment[];
  exercises: ExerciseRef[];
  sections: LessonSection[];
}

// ---------------------------------------------------------------------------
// §4 WPILib embed
// ---------------------------------------------------------------------------

export type WpilibWorkbenchStatus = "queued" | "starting" | "ready" | "error";

export interface WpilibWorkbenchProps {
  lessonId: string;
  studentId: string;
  /** Controls whether the telemetry panel renders. */
  mode: "editor" | "editor+sim";
  /** Short-lived, backend-issued — never a bare guessable session id. */
  authToken?: string;
  onStatusChange?: (status: WpilibWorkbenchStatus) => void;
  onError?: (reason: string) => void;
  className?: string;
  style?: CSSProperties;
}

/**
 * Non-React pub/sub store shape shared between the WpilibWorkbench and AiAssistantPanel
 * embeds (ARCHITECTURE.md §4.3), so the AI assistant can answer "what does the student's
 * code look like right now" without a direct prop coupling between the two components.
 */
export interface WorkspaceSnapshot {
  lessonId: string;
  activeFile?: string;
  fileContents?: Record<string, string>;
  lastRunState?: "idle" | "building" | "running" | "error" | "stopped";
  lastError?: string;
}

// ---------------------------------------------------------------------------
// §5 AI teaching assistant
// ---------------------------------------------------------------------------

export interface AiAssistantSuggestionChip {
  label: string;
  prompt: string;
}

export interface AiAssistantEvent {
  type: string;
  [key: string]: unknown;
}

export interface AiAssistantPanelProps {
  lessonId: string;
  sectionId: string;
  exerciseId?: string;
  suggestionChips?: AiAssistantSuggestionChip[];
  defaultOpen?: boolean;
  /** Deferred to v2 — do not wire on every keystroke. */
  currentEditorContent?: string;
  onEvent?: (event: AiAssistantEvent) => void;
}

export interface AssistantErrorBody {
  error: string;
  code?: "missing_context" | "upstream_error" | "rate_limited" | "missing_api_key" | "invalid_api_key";
}

// ---------------------------------------------------------------------------
// Progress store (lib/progress-store.ts)
// ---------------------------------------------------------------------------

export interface LessonProgress {
  lessonId: string;
  /** Ids of AgendaSegment/ExerciseRef entries the student/mentor has checked off. */
  completedItemIds: string[];
  updatedAt: string;
}
