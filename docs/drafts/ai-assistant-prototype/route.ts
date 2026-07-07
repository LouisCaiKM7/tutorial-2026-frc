/**
 * THROWAWAY REFERENCE CODE — not production code.
 *
 * Illustrates the shape of the Next.js Route Handler described in
 * docs/drafts/ai-assistant.md §2 and §4.2 — a POST /api/assistant endpoint
 * that resolves lesson context, builds the system prompt, and streams a
 * Claude Sonnet 5 response back to the browser. This has not been run or
 * type-checked against a real Next.js project — treat it as a starting
 * skeleton for the coding phase, not finished code. Error handling, request
 * validation (e.g. with zod), and rate limiting are sketched, not complete.
 *
 * Assumed location if adopted for real: app/api/assistant/route.ts
 */

import Anthropic from "@anthropic-ai/sdk";
import { buildSystemPrompt, fallbackContext, type SectionAiContext } from "./system-prompt";

// --- Lesson context lookup -------------------------------------------------
// Placeholder for the real lookup described in ai-assistant.md §2.2 / §4.3.
// Whoever owns lesson content (curriculum agent) needs to supply the real
// implementation; this stub always falls back so the route is exercisable
// before that data exists.
async function getLessonContext(
  lessonId: string,
  sectionId: string,
  exerciseId?: string,
): Promise<SectionAiContext> {
  // TODO: replace with a real lookup against lesson frontmatter / metadata.
  void exerciseId;
  return fallbackContext(lessonId, sectionId);
}

// --- Request shape (docs/drafts/ai-assistant.md §4.2) ----------------------
interface AssistantRequestBody {
  messages: { role: "user" | "assistant"; content: string }[];
  lessonId: string;
  sectionId: string;
  exerciseId?: string;
  currentEditorContent?: string; // optional, v2-leaning — see §4.1
}

const MODEL = "claude-sonnet-5";
const MAX_TOKENS = 1024; // deliberately capped — see ai-assistant.md §2.4

export async function POST(req: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("ANTHROPIC_API_KEY is not set — cannot reach the assistant.");
    return jsonError("The assistant is temporarily unavailable.", "missing_config", 500);
  }

  let body: AssistantRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonError("Malformed request body.", "bad_request", 400);
  }

  const { messages, lessonId, sectionId, exerciseId } = body;
  if (!Array.isArray(messages) || messages.length === 0 || !lessonId || !sectionId) {
    return jsonError(
      "Request must include messages, lessonId, and sectionId.",
      "missing_context",
      400,
    );
  }

  // TODO: basic per-session/IP throttle belongs here before the Anthropic
  // call — see ai-assistant.md §2.4. Omitted in this skeleton.

  const context = await getLessonContext(lessonId, sectionId, exerciseId);
  const systemPrompt = buildSystemPrompt(context);

  const client = new Anthropic({ apiKey });

  try {
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      // Prompt caching: many students in the same live class hit the same
      // (lessonId, sectionId) concurrently, so the system prompt is often
      // byte-identical across their first message — see ai-assistant.md §2.6.
      system: [
        {
          type: "text",
          text: systemPrompt,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });

    // Forward the text stream straight through to the browser. The
    // AiAssistantPanel reads this as plain text chunks and appends them to
    // the in-progress assistant message (docs/drafts/ai-assistant.md §2.4).
    const encoder = new TextEncoder();
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              controller.enqueue(encoder.encode(event.delta.text));
            }
          }
          controller.close();
        } catch (err) {
          console.error("Assistant stream error:", err);
          controller.error(err);
        }
      },
    });

    return new Response(readable, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (err) {
    console.error("Anthropic request failed:", err);
    return jsonError(
      "The assistant couldn't respond just now — try again in a moment.",
      "upstream_error",
      500,
    );
  }
}

function jsonError(error: string, code: string, status: number): Response {
  return new Response(JSON.stringify({ error, code }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
