"use client";

import * as React from "react";
import { clsx } from "@/lib/clsx";
import { Button } from "@/components/ui/Button";
import { CodeBlock, type CodeBlockLanguage } from "@/components/content/CodeBlock";
import { getLessonMeta } from "@/lib/lessons";
import { useWorkspaceSnapshot } from "@/lib/workspace-store";
import type { AiAssistantPanelProps, AiAssistantSuggestionChip, AssistantErrorBody } from "@/lib/types";

/**
 * Real implementation of the embedded AI teaching assistant (ARCHITECTURE.md §5,
 * docs/drafts/ai-assistant.md §3/§4). Collapsible right-side drawer that streams
 * `POST /api/assistant` token-by-token into a markdown-rendered chat transcript, scoped to
 * the student's current lesson/section/exercise.
 *
 * Conversation state is client-side only (§2.3): plain React state, mirrored to
 * `sessionStorage` per lesson so a mid-class refresh doesn't lose the chat, reset whenever
 * `lessonId` changes, and always resettable via the "New chat" button. `currentEditorContent`
 * is accepted per the prop contract but deliberately not read — deferred to v2 (§4.1).
 */

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  /** UI-only section-transition marker (§2.3) — rendered as a divider, not a chat bubble. */
  isNote?: boolean;
};

const OPEN_STORAGE_KEY = "ai-assistant:open";
const API_KEY_STORAGE_KEY = "ai-assistant:api-key";
const NARROW_VIEWPORT_QUERY = "(max-width: 899px)";
const PASTE_COLLAPSE_LINE_THRESHOLD = 15;

/** Bring-your-own-key (ARCHITECTURE.md §5): read once per render from the student's own
 * localStorage — never sent anywhere but straight to `/api/assistant` in a request header. */
function readStoredApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(API_KEY_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

const DEFAULT_SUGGESTION_CHIPS: AiAssistantSuggestionChip[] = [
  { label: "Explain this concept", prompt: "Can you explain the concept from this section in plain terms?" },
  { label: "Why won't my code compile?", prompt: "My code won't compile — can you help me find the bug?" },
  { label: "Give me a hint", prompt: "I'm stuck on this exercise — give me a hint, not the full answer." },
  { label: "What's next?", prompt: "What should I focus on next in this section?" },
];

function messagesStorageKey(lessonId: string): string {
  return `ai-assistant:messages:${lessonId}`;
}

function readMirroredMessages(lessonId: string): ChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(messagesStorageKey(lessonId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

const KNOWN_CODE_LANGUAGES: readonly CodeBlockLanguage[] = ["java", "bash", "shell", "text", "xml", "properties"];

function normalizeCodeLanguage(lang: string | undefined): CodeBlockLanguage {
  const lower = lang?.toLowerCase();
  if (lower && (KNOWN_CODE_LANGUAGES as readonly string[]).includes(lower)) {
    return lower as CodeBlockLanguage;
  }
  if (lower === "sh") return "shell";
  return "text";
}

type ContentPart = { type: "code"; lang?: string; code: string } | { type: "text"; text: string };

/** Minimal markdown-lite splitter: fenced code blocks become `CodeBlock`s (§3.2 item 3 —
 * reuses the same syntax-highlight-adjacent primitive the lesson MDX content uses), and
 * inline `` `code` `` / `**bold**` are handled in `renderInlineText`. Not a full markdown
 * parser — chat replies are short, structured prose plus code fences, not arbitrary MDX. */
function splitCodeFences(content: string): ContentPart[] {
  const parts: ContentPart[] = [];
  const fence = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(content))) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", text: content.slice(lastIndex, match.index) });
    }
    parts.push({ type: "code", lang: match[1], code: match[2] ?? "" });
    lastIndex = fence.lastIndex;
  }
  if (lastIndex < content.length) {
    parts.push({ type: "text", text: content.slice(lastIndex) });
  }
  return parts;
}

function renderInlineText(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).filter((t) => t.length > 0);
  return tokens.map((token, i) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length > 1) {
      return (
        <code
          key={`${keyPrefix}-${i}`}
          className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[0.85em] dark:bg-slate-700"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 3) {
      return <strong key={`${keyPrefix}-${i}`}>{token.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{token}</React.Fragment>;
  });
}

function MessageContent({ content }: { content: string }) {
  const parts = React.useMemo(() => splitCodeFences(content), [content]);
  return (
    <>
      {parts.map((part, i) =>
        part.type === "code" ? (
          <CodeBlock key={i} language={normalizeCodeLanguage(part.lang)}>
            {part.code}
          </CodeBlock>
        ) : (
          part.text.split(/\n{2,}/).map((paragraph, j) =>
            paragraph.trim().length === 0 ? null : (
              <p key={`${i}-${j}`} className="whitespace-pre-wrap [&:not(:first-child)]:mt-2">
                {renderInlineText(paragraph, `${i}-${j}`)}
              </p>
            ),
          )
        ),
      )}
    </>
  );
}

export function AiAssistantPanel({
  lessonId,
  sectionId,
  exerciseId,
  suggestionChips,
  defaultOpen = false,
  // Deferred to v2 (docs/drafts/ai-assistant.md §4.1) — accepted for prop-contract
  // compatibility but intentionally not read here.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  currentEditorContent: _currentEditorContent,
  onEvent,
}: AiAssistantPanelProps) {
  const lesson = getLessonMeta(lessonId);
  const section = lesson?.sections.find((s) => s.id === sectionId);
  const exercise = exerciseId ? lesson?.exercises.find((e) => e.id === exerciseId) : undefined;
  const workspace = useWorkspaceSnapshot(lessonId);

  const [open, setOpenState] = React.useState(defaultOpen);
  const [isNarrow, setIsNarrow] = React.useState(false);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [composerCollapsedLines, setComposerCollapsedLines] = React.useState<number | null>(null);
  const [apiKey, setApiKey] = React.useState("");
  const [showSettings, setShowSettings] = React.useState(false);
  const [apiKeyDraft, setApiKeyDraft] = React.useState("");

  const messagesRef = React.useRef<ChatMessage[]>(messages);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const isFirstMountForLesson = React.useRef(true);
  const lastSectionIdRef = React.useRef(sectionId);

  React.useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Restore collapsed/expanded state from sessionStorage post-mount (§3.1) — done in an
  // effect rather than the initial state so the first client render still matches
  // `defaultOpen` (avoids a hydration mismatch); a one-frame flash is an acceptable tradeoff.
  React.useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(OPEN_STORAGE_KEY);
      if (stored !== null) setOpenState(stored === "1");
    } catch {
      // sessionStorage unavailable (private mode, etc.) — fall back to defaultOpen.
    }
  }, []);

  // Restore the student's own Anthropic API key (bring-your-own-key, ARCHITECTURE.md §5).
  React.useEffect(() => {
    const stored = readStoredApiKey();
    setApiKey(stored);
    setApiKeyDraft(stored);
  }, []);

  React.useEffect(() => {
    const mq = window.matchMedia(NARROW_VIEWPORT_QUERY);
    setIsNarrow(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Full reset (and sessionStorage hydration) whenever lessonId changes — §2.3.
  React.useEffect(() => {
    isFirstMountForLesson.current = true;
    lastSectionIdRef.current = sectionId;
    setMessages(readMirroredMessages(lessonId));
    setDraft("");
    setComposerCollapsedLines(null);
    // Only lessonId should trigger the full reset; sectionId transitions are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  // Lightweight section-transition note within the same lesson — §2.3 ("keep it across
  // sectionId changes ... with a lightweight system-note"). Skipped (silently) if the last
  // turn is already a user message with no assistant reply yet, since Claude's Messages API
  // requires strictly alternating roles and we'd rather drop the cosmetic note than send a
  // request that fails validation.
  React.useEffect(() => {
    if (isFirstMountForLesson.current) {
      isFirstMountForLesson.current = false;
      lastSectionIdRef.current = sectionId;
      return;
    }
    if (lastSectionIdRef.current === sectionId) return;
    lastSectionIdRef.current = sectionId;
    const title = section?.title ?? sectionId;
    setMessages((prev) => {
      if (prev.length > 0 && prev[prev.length - 1]?.role === "user") return prev;
      return [...prev, { role: "user", content: `↳ Moved to: ${title}`, isNote: true }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  // Mirror to sessionStorage (§2.3) so a mid-class refresh doesn't lose the conversation.
  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(messagesStorageKey(lessonId), JSON.stringify(messages));
    } catch {
      // Best-effort only.
    }
  }, [messages, lessonId]);

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, streaming]);

  React.useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, [draft, composerCollapsedLines]);

  const setOpen = React.useCallback((next: boolean) => {
    setOpenState(next);
    try {
      window.sessionStorage.setItem(OPEN_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Best-effort only.
    }
  }, []);

  const toggle = React.useCallback(() => {
    setOpen(!open);
    onEvent?.({ type: !open ? "panel_opened" : "panel_closed", lessonId, sectionId });
  }, [open, setOpen, onEvent, lessonId, sectionId]);

  const saveApiKey = React.useCallback(() => {
    const trimmed = apiKeyDraft.trim();
    setApiKey(trimmed);
    try {
      if (trimmed) window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
      else window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    } catch {
      // Best-effort only.
    }
    setShowSettings(false);
  }, [apiKeyDraft]);

  const clearApiKey = React.useCallback(() => {
    setApiKey("");
    setApiKeyDraft("");
    try {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY);
    } catch {
      // Best-effort only.
    }
  }, []);

  // Keyboard shortcut (Ctrl+/ or Cmd+/) — §3.1.
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  const send = React.useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || streaming) return;

      const userMessage: ChatMessage = { role: "user", content: text };
      const requestHistory = [...messagesRef.current, userMessage].map(({ role, content }) => ({ role, content }));

      setMessages((m) => [...m, userMessage]);
      setDraft("");
      setComposerCollapsedLines(null);
      setStreaming(true);
      onEvent?.({ type: "message_sent", lessonId, sectionId, exerciseId });

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(apiKey ? { "x-anthropic-api-key": apiKey } : {}),
          },
          body: JSON.stringify({ messages: requestHistory, lessonId, sectionId, exerciseId }),
        });

        if (!res.ok || !res.body) {
          const errBody: AssistantErrorBody = await res
            .json()
            .catch((): AssistantErrorBody => ({ error: "Something went wrong. Please try again." }));
          setMessages((m) => [...m, { role: "assistant", content: `⚠️ ${errBody.error}` }]);
          onEvent?.({ type: "error", code: errBody.code, lessonId, sectionId });
          if (errBody.code === "missing_api_key" || errBody.code === "invalid_api_key") {
            setShowSettings(true);
          }
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let assistantText = "";
        setMessages((m) => [...m, { role: "assistant", content: "" }]);

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          assistantText += decoder.decode(value, { stream: true });
          const snapshot = assistantText;
          setMessages((m) => [...m.slice(0, -1), { role: "assistant", content: snapshot }]);
        }
        onEvent?.({ type: "response_received", lessonId, sectionId, exerciseId });
      } catch {
        setMessages((m) => [
          ...m,
          { role: "assistant", content: "⚠️ Something went wrong reaching the assistant. Please try again." },
        ]);
        onEvent?.({ type: "error", lessonId, sectionId });
      } finally {
        setStreaming(false);
      }
    },
    [streaming, lessonId, sectionId, exerciseId, onEvent, apiKey],
  );

  const handleChipClick = React.useCallback(
    (chip: AiAssistantSuggestionChip) => {
      onEvent?.({ type: "suggestion_chip_clicked", lessonId, sectionId, label: chip.label, prompt: chip.prompt });
      void send(chip.prompt);
    },
    [send, onEvent, lessonId, sectionId],
  );

  const handleNewConversation = React.useCallback(() => {
    setMessages([]);
    setDraft("");
    setComposerCollapsedLines(null);
    try {
      window.sessionStorage.removeItem(messagesStorageKey(lessonId));
    } catch {
      // Best-effort only.
    }
    onEvent?.({ type: "conversation_reset", lessonId, sectionId });
  }, [lessonId, sectionId, onEvent]);

  const handlePaste = React.useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData("text");
    const lineCount = pasted.split("\n").length;
    if (lineCount > PASTE_COLLAPSE_LINE_THRESHOLD) {
      // Let the paste land in the textarea's value first, then collapse the composer view —
      // the full text is still what gets sent (§3.2 item 4), only the visual is collapsed.
      window.setTimeout(() => setComposerCollapsedLines(lineCount), 0);
    }
  }, []);

  const handleComposerKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (draft.trim() && !streaming) void send(draft);
      }
    },
    [draft, streaming, send],
  );

  const chips = suggestionChips && suggestionChips.length > 0 ? suggestionChips : DEFAULT_SUGGESTION_CHIPS;
  const workspaceErrorPrompt =
    workspace.lastRunState === "error" && workspace.lastError
      ? `I'm getting this error when I try to build/run my code:\n\n\`\`\`\n${workspace.lastError}\n\`\`\`\n\nCan you help me understand what's wrong?`
      : null;

  const contextLine = lesson ? `Lesson ${lesson.number} · ${lesson.title}` : lessonId;
  const contextSubline = exercise?.title ?? section?.title ?? sectionId;

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label="Open AI assistant (Ctrl+/)"
        title="Ask AI — Ctrl+/"
        className="fixed right-0 top-1/2 z-40 flex -translate-y-1/2 items-center gap-2 rounded-l-md border border-r-0 border-slate-300 bg-white px-2 py-4 text-sm font-medium text-slate-700 shadow-md hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        style={{ writingMode: "vertical-rl" }}
      >
        <span aria-hidden>🤖</span>
        <span>Ask AI</span>
      </button>
    );
  }

  return (
    <div
      role="complementary"
      aria-label="AI teaching assistant"
      className={clsx(
        "fixed z-50 flex flex-col border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950",
        isNarrow ? "inset-0" : "right-0 top-0 h-full w-[380px] max-w-[90vw] border-l",
      )}
    >
      <header className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">AI Assistant</div>
          <div className="truncate text-xs text-slate-500 dark:text-slate-400">{contextLine}</div>
          <div className="truncate text-[11px] text-slate-400 dark:text-slate-500">{contextSubline}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSettings((s) => !s)}
            title="Assistant settings — add your Anthropic API key"
            aria-label="Assistant settings"
          >
            ⚙
          </Button>
          <Button variant="ghost" size="sm" onClick={handleNewConversation} title="New conversation">
            New chat
          </Button>
          <Button variant="ghost" size="sm" onClick={toggle} aria-label="Collapse assistant" title="Collapse (Ctrl+/)">
            ✕
          </Button>
        </div>
      </header>

      {showSettings ? (
        <div className="space-y-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Your Anthropic API key
          </label>
          <input
            type="password"
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            placeholder="sk-ant-..."
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Stored only in your browser, sent straight to Anthropic per question — never saved on
            our server. Get a key at{" "}
            <a
              href="https://console.anthropic.com/settings/keys"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              console.anthropic.com/settings/keys
            </a>
            .
          </p>
          <div className="flex justify-end gap-2">
            {apiKey ? (
              <Button variant="ghost" size="sm" onClick={clearApiKey}>
                Remove key
              </Button>
            ) : null}
            <Button size="sm" onClick={saveApiKey} disabled={apiKeyDraft.trim() === apiKey}>
              Save
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 px-4 py-2 dark:border-slate-800">
        {chips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={streaming}
            onClick={() => handleChipClick(chip)}
            className="shrink-0 whitespace-nowrap rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {chip.label}
          </button>
        ))}
        {workspaceErrorPrompt ? (
          <button
            type="button"
            disabled={streaming}
            onClick={() => handleChipClick({ label: "Debug my last error", prompt: workspaceErrorPrompt })}
            className="shrink-0 whitespace-nowrap rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs text-red-700 hover:bg-red-100 disabled:pointer-events-none disabled:opacity-50 dark:border-red-900 dark:bg-red-950 dark:text-red-300 dark:hover:bg-red-900"
          >
            Debug my last error
          </button>
        ) : null}
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {apiKey ? (
              "Ask a question about this section, paste an error, or tap a suggestion above."
            ) : (
              <>
                Add your Anthropic API key (⚙ above) to start chatting — it&apos;s free to create
                one and you&apos;re only billed for what you use.
              </>
            )}
          </p>
        ) : null}
        {messages.map((m, i) =>
          m.isNote ? (
            <div key={i} className="text-center text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {m.content}
            </div>
          ) : (
            <div
              key={i}
              className={clsx(
                "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                m.role === "user"
                  ? "ml-auto bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100",
              )}
            >
              <MessageContent content={m.content} />
              {streaming && i === messages.length - 1 && m.role === "assistant" ? (
                <span aria-hidden className="ml-0.5 inline-block animate-pulse">
                  ▍
                </span>
              ) : null}
            </div>
          ),
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim() && !streaming) void send(draft);
        }}
        className="border-t border-slate-200 p-3 dark:border-slate-800"
      >
        {composerCollapsedLines !== null ? (
          <button
            type="button"
            onClick={() => setComposerCollapsedLines(null)}
            className="w-full rounded-md border border-dashed border-slate-300 px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Pasted code ({composerCollapsedLines} lines) — click to expand
          </button>
        ) : (
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={handleComposerKeyDown}
            placeholder="Ask a question, or paste an error / code snippet..."
            rows={2}
            disabled={streaming}
            className="max-h-48 w-full resize-none rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        )}
        <div className="mt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={streaming || !draft.trim()}>
            {streaming ? "Thinking…" : "Send"}
          </Button>
        </div>
      </form>

      <p className="border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Hints first — I won&apos;t just hand you the solution. Check docs.wpilib.edu too.
      </p>
    </div>
  );
}
