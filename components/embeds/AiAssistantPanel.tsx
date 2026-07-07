"use client";

import * as React from "react";
import { useWorkspaceSnapshot } from "@/lib/workspace-store";
import type { AiAssistantPanelProps } from "@/lib/types";

/**
 * STUB — realistic placeholder matching `AiAssistantPanelProps` (ARCHITECTURE.md §5).
 *
 * The real implementation (streaming `POST /api/assistant`, the hint-ladder pedagogy, the
 * `SectionAiContext`-scoped system prompt) is the AI Assistant Coding Agent's scope — do
 * not wire a real Anthropic Messages API call here. This stub demonstrates the contract:
 * it renders suggestion chips, reads the shared `WorkspaceSnapshot` (ARCHITECTURE.md §4.3)
 * to show the bridge from the WPILib embed works without a direct prop coupling, and emits
 * `onEvent` for chip clicks / open-close so callers can already wire analytics against it.
 */
export function AiAssistantPanel({
  lessonId,
  sectionId,
  exerciseId,
  suggestionChips,
  defaultOpen = false,
  // `currentEditorContent` is intentionally not destructured — accepted per
  // AiAssistantPanelProps (ARCHITECTURE.md §5) but deferred to v2, so this stub doesn't
  // read it yet.
  onEvent,
}: AiAssistantPanelProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const workspace = useWorkspaceSnapshot(lessonId);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    onEvent?.({ type: next ? "panel_opened" : "panel_closed", lessonId, sectionId });
  };

  return (
    <div className="rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between gap-2 rounded-t-lg bg-slate-50 px-4 py-2 text-left dark:bg-slate-900"
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          AI Assistant — pending /api/assistant implementation, see ARCHITECTURE.md §5
        </span>
        <span aria-hidden className="text-slate-400">{open ? "−" : "+"}</span>
      </button>

      {open ? (
        <div className="space-y-3 p-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            In the real implementation this streams from Claude Sonnet 5 via{" "}
            <code>POST /api/assistant</code>, scoped to lesson <code>{lessonId}</code>,
            section <code>{sectionId}</code>
            {exerciseId ? (
              <>
                , exercise <code>{exerciseId}</code>
              </>
            ) : null}
            .
          </p>

          <div className="rounded-md bg-slate-100 p-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            Workspace bridge check (from <code>lib/workspace-store.ts</code>): active file{" "}
            <code>{workspace.activeFile ?? "none"}</code>, run state{" "}
            <code>{workspace.lastRunState ?? "idle"}</code>.
          </div>

          {suggestionChips && suggestionChips.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {suggestionChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onEvent?.({ type: "suggestion_chip_clicked", lessonId, sectionId, prompt: chip.prompt })}
                  className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          ) : null}

          <textarea
            disabled
            placeholder="Ask a question... (stub — not wired to a backend)"
            className="w-full resize-none rounded-md border border-slate-300 bg-slate-50 p-2 text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900"
            rows={2}
          />
        </div>
      ) : null}
    </div>
  );
}
