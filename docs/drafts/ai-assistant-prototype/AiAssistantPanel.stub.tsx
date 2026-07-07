/**
 * THROWAWAY REFERENCE CODE — not production code.
 *
 * Bare-bones skeleton of <AiAssistantPanel /> illustrating the props
 * contract from docs/drafts/ai-assistant.md §4.1 and the basic structure
 * from §3 (collapsed tab / expanded drawer, chips, streaming message list).
 * No real styling, no accessibility polish, no error-state UI — this exists
 * to make the contract concrete for the Web Structure Design Agent and the
 * coding agent, not to be shipped as-is.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AiAssistantPanelProps {
  lessonId: string;
  sectionId: string;
  exerciseId?: string;
  suggestionChips?: { label: string; prompt: string }[];
  defaultOpen?: boolean;
  /** Deferred to v2 — see ai-assistant.md §4.1. Not wired up in this stub. */
  currentEditorContent?: string;
  onEvent?: (event: { type: string; [key: string]: unknown }) => void;
}

type ChatMessage = { role: "user" | "assistant"; content: string };

const DEFAULT_CHIPS = [
  { label: "Explain this concept", prompt: "Can you explain the concept from this section?" },
  { label: "Why won't my code compile?", prompt: "My code won't compile, can you help me debug it?" },
  { label: "What's next?", prompt: "What should I focus on next in this section?" },
];

export function AiAssistantPanel({
  lessonId,
  sectionId,
  exerciseId,
  suggestionChips,
  defaultOpen = false,
  onEvent,
}: AiAssistantPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const lastLessonId = useRef(lessonId);

  // Reset conversation on lesson change (ai-assistant.md §2.3).
  useEffect(() => {
    if (lastLessonId.current !== lessonId) {
      setMessages([]);
      lastLessonId.current = lessonId;
    }
  }, [lessonId]);

  const send = useCallback(
    async (text: string) => {
      const nextMessages: ChatMessage[] = [...messages, { role: "user", content: text }];
      setMessages(nextMessages);
      setDraft("");
      setStreaming(true);
      onEvent?.({ type: "message_sent" });

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextMessages,
            lessonId,
            sectionId,
            exerciseId,
          }),
        });

        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({ error: "Something went wrong." }));
          setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${err.error}` }]);
          onEvent?.({ type: "error", code: err.code });
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let assistantText = "";
        setMessages((m) => [...m, { role: "assistant", content: "" }]);

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          assistantText += decoder.decode(value, { stream: true });
          setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: assistantText }]);
        }
        onEvent?.({ type: "response_received" });
      } finally {
        setStreaming(false);
      }
    },
    [messages, lessonId, sectionId, exerciseId, onEvent],
  );

  const chips = suggestionChips ?? DEFAULT_CHIPS;

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} aria-label="Open AI assistant">
        Ask AI
      </button>
    );
  }

  return (
    <div role="complementary" aria-label="AI teaching assistant">
      <header>
        <span>AI Assistant</span>
        <span>{lessonId} · {sectionId}</span>
        <button onClick={() => setMessages([])} aria-label="New conversation">
          New conversation
        </button>
        <button onClick={() => setOpen(false)} aria-label="Collapse assistant">
          ×
        </button>
      </header>

      <div>
        {chips.map((chip) => (
          <button key={chip.label} onClick={() => send(chip.prompt)} disabled={streaming}>
            {chip.label}
          </button>
        ))}
      </div>

      <div>
        {messages.map((m, i) => (
          <div key={i} data-role={m.role}>
            {m.content}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim() && !streaming) send(draft.trim());
        }}
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask a question, or paste an error / code snippet..."
        />
        <button type="submit" disabled={streaming || !draft.trim()}>
          Send
        </button>
      </form>

      <footer>
        Hints first — I won't just hand you the solution. Check docs.wpilib.edu too.
      </footer>
    </div>
  );
}
