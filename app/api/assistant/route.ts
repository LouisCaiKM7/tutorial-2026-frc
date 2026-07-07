import Anthropic, { RateLimitError } from "@anthropic-ai/sdk";
import { resolveSectionContext } from "@/lib/ai-assistant/lesson-context";
import { buildSystemPrompt, buildFallbackSystemPrompt } from "@/lib/ai-assistant/system-prompt";
import type { AssistantErrorBody } from "@/lib/types";

/**
 * POST /api/assistant — real implementation of ARCHITECTURE.md §5 / docs/drafts/ai-assistant.md
 * §2 & §4.2.
 *
 * 1. Resolve the (lessonId, sectionId[, exerciseId]) request against the real lesson
 *    registry (lib/lessons.ts) into a SectionAiContext (lib/types.ts).
 * 2. Build the §1.5 system prompt from that context, degrading to a generic fallback prompt
 *    if the section isn't found (§2.2) rather than failing the request.
 * 3. Call the Anthropic Messages API with streaming + prompt caching on the system block,
 *    and stream the plain-text response straight through to the browser.
 *
 * `ANTHROPIC_API_KEY` is read only in this server module, never sent to the client.
 */

type ChatRole = "user" | "assistant";
interface ChatMessage {
  role: ChatRole;
  content: string;
}

interface AssistantRequestBody {
  messages?: ChatMessage[];
  lessonId?: string;
  sectionId?: string;
  exerciseId?: string;
  /** Accepted per AiAssistantPanelProps (lib/types.ts) but deferred to v2 — not read here. */
  currentEditorContent?: string;
}

const MODEL = "claude-sonnet-5";
// Deliberately capped, not an oversight — see ai-assistant.md §1.5 STYLE ("keep responses
// short") and §2.4. A low cap also acts as a soft guardrail against dumping an entire file
// as one giant code block.
const MAX_TOKENS = 1024;

function jsonError(body: AssistantErrorBody, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isValidMessages(value: unknown): value is ChatMessage[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (m): m is ChatMessage =>
        typeof m === "object" &&
        m !== null &&
        (m as { role?: unknown }).role !== undefined &&
        ((m as { role?: unknown }).role === "user" || (m as { role?: unknown }).role === "assistant") &&
        typeof (m as { content?: unknown }).content === "string",
    )
  );
}

function handleUpstreamError(err: unknown): Response {
  console.error("[api/assistant] Anthropic request failed before streaming began:", err);
  if (err instanceof RateLimitError) {
    return jsonError(
      {
        error: "The assistant is getting a lot of requests right now — try again shortly.",
        code: "rate_limited",
      },
      429,
    );
  }
  return jsonError(
    { error: "The assistant couldn't respond just now — try again in a moment.", code: "upstream_error" },
    500,
  );
}

export async function POST(req: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    // Fail loudly server-side, generic message to the client — per ARCHITECTURE.md §5 /
    // ai-assistant.md §2.1: never a silent hang.
    console.error(
      "[api/assistant] ANTHROPIC_API_KEY is not set — cannot reach the Anthropic API. " +
        "Copy .env.local.example to .env.local and provide a real key (mentor-provisioned).",
    );
    return jsonError(
      { error: "The assistant is temporarily unavailable. Please try again later.", code: "upstream_error" },
      500,
    );
  }

  let body: AssistantRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonError({ error: "Malformed request body.", code: "missing_context" }, 400);
  }

  const { messages, lessonId, sectionId, exerciseId } = body;

  if (!lessonId || !sectionId || !isValidMessages(messages)) {
    return jsonError(
      {
        error: "Request must include a non-empty messages array, lessonId, and sectionId.",
        code: "missing_context",
      },
      400,
    );
  }

  const resolved = resolveSectionContext(lessonId, sectionId, exerciseId);

  // Unknown lessonId is a genuinely malformed request (lessonId is always sourced from this
  // app's own routing) — 400, per ai-assistant.md §4.2's recommended status codes.
  if (resolved.status === "unknown_lesson") {
    return jsonError({ error: `Unknown lessonId "${lessonId}".`, code: "missing_context" }, 400);
  }

  // Unknown sectionId (e.g. content porting still in progress for that section) degrades
  // gracefully to a generic system prompt instead of failing the request — ai-assistant.md
  // §2.2 / §4.3.
  const systemPrompt =
    resolved.status === "ok"
      ? buildSystemPrompt(resolved.context)
      : buildFallbackSystemPrompt(lessonId, sectionId);

  const client = new Anthropic({ apiKey });

  const anthropicStream = client.messages.stream({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    // Prompt caching: concurrent students on the same (lessonId, sectionId) share a
    // byte-identical system prompt within the class — see ai-assistant.md §2.6.
    system: [
      {
        type: "text",
        text: systemPrompt,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
  });

  // Wait for the connection to actually succeed (or fail) before committing to a streamed
  // Response — `emitted("connect")` rejects if the stream errors first. This is what lets a
  // bad API key / invalid request / upstream rate limit still come back as a proper JSON
  // error with the right status code instead of a broken/empty stream (ai-assistant.md §4.2).
  try {
    await anthropicStream.emitted("connect");
  } catch (err) {
    return handleUpstreamError(err);
  }

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      anthropicStream.on("text", (textDelta) => {
        controller.enqueue(encoder.encode(textDelta));
      });
      anthropicStream.on("end", () => {
        controller.close();
      });
      anthropicStream.on("error", (err) => {
        console.error("[api/assistant] Stream error mid-response:", err);
        controller.error(err);
      });
    },
    cancel() {
      anthropicStream.abort();
    },
  });

  return new Response(readable, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
