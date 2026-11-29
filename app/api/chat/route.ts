import { NextResponse } from "next/server";
import { answerQuestion, MAX_QUESTION_CHARS, MAX_TURNS, todayPacific } from "@/lib/agent";
import { cacheKey, getCached, putCached, type CachedAnswer } from "@/lib/answerCache";
import { describeGeminiError, hasGeminiKey } from "@/lib/gemini";
import { logQuestion } from "@/lib/questionLog";
import { corpusAvailable, loadCorpus } from "@/lib/retrieval";
import { vectorConfigured } from "@/lib/vectorStore";
import type { AgentAnswer, ChatMessage } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Body {
  messages?: ChatMessage[];
  session?: string;
  /** true: reply as a stream of JSON lines (the chat widget). Otherwise one JSON object (scripts, the eval runner). */
  stream?: boolean;
  /** true: skip the answer cache (the eval runner, so each run is a fresh answer). */
  noCache?: boolean;
}

/**
 * Warm-up: the chat calls this when the page opens, so the saved pages are loaded into memory while the
 * visitor is still typing instead of on their first question.
 */
export async function GET() {
  const t0 = performance.now();
  if (corpusAvailable()) loadCorpus();
  return NextResponse.json(
    { ok: true, ready: hasGeminiKey(), warmMs: Math.round(performance.now() - t0) },
    { headers: { "cache-control": "no-store" } },
  );
}

function publicAnswer(a: CachedAnswer) {
  return { status: a.status, answer: a.answer, sources: a.sources, followUps: a.followUps ?? [], options: a.options ?? [] };
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_QUESTION_CHARS) }));
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user" || !last.content.trim()) {
    return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  }
  if (!hasGeminiKey()) {
    return NextResponse.json({ error: "The assistant is not configured yet (missing GEMINI_API_KEY)." }, { status: 503 });
  }
  if (!corpusAvailable() && !vectorConfigured()) {
    return NextResponse.json({ error: "The assistant's data store has not been built yet (run npm run corpus)." }, { status: 503 });
  }

  const turn = messages.filter((m) => m.role === "user").length;
  const session = body.session ?? "unknown";
  const key = cacheKey(messages, todayPacific());
  const cached = body.noCache ? undefined : await getCached(key);
  const log = (status: string) => logQuestion({ at: new Date().toISOString(), session, turn, question: last.content, status });
  const failure = (e: unknown) => {
    console.error("[chat] failed:", e);
    const known = describeGeminiError(e);
    return {
      status: known?.status ?? 500,
      message: known?.message ?? "Sorry, something went wrong on our side. Please try again in a moment.",
    };
  };

  // ---------- one JSON object (scripts and the eval runner)
  if (!body.stream) {
    if (cached) {
      await log(cached.status);
      return NextResponse.json({ ...publicAnswer(cached), cached: true });
    }
    try {
      const result = await answerQuestion(messages);
      await Promise.all([log(result.status), putCached(key, result)]);
      return NextResponse.json(
        { ...publicAnswer(result), timings: result.debug?.timings },
        { headers: serverTiming(result) },
      );
    } catch (e) {
      await log("error");
      const f = failure(e);
      return NextResponse.json({ error: f.message }, { status: f.status });
    }
  }

  // ---------- a stream of JSON lines: {"type":"stage"}, {"type":"delta","text"}, then {"type":"final"} or {"type":"error"}
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
        } catch {
          // the visitor closed the chat; keep going so the answer still gets cached and logged
        }
      };
      try {
        if (cached) {
          send({ type: "final", ...publicAnswer(cached), cached: true });
          await log(cached.status);
          return;
        }
        send({ type: "stage", stage: "searching" });
        const result = await answerQuestion(messages, {
          onStage: (stage) => send({ type: "stage", stage }),
          onDelta: (text) => send({ type: "delta", text }),
        });
        send({ type: "final", ...publicAnswer(result), timings: result.debug?.timings });
        await Promise.all([log(result.status), putCached(key, result)]);
      } catch (e) {
        const f = failure(e);
        send({ type: "error", error: f.message, status: f.status });
        await log("error");
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}

function serverTiming(a: AgentAnswer): Record<string, string> {
  const t = a.debug?.timings;
  if (!t) return {};
  const parts = [
    t.rewriteMs !== undefined ? `rewrite;dur=${t.rewriteMs}` : "",
    t.searchMs !== undefined ? `search;dur=${t.searchMs}` : "",
    t.answerMs !== undefined ? `answer;dur=${t.answerMs}` : "",
    t.totalMs !== undefined ? `total;dur=${t.totalMs}` : "",
  ].filter(Boolean);
  return parts.length ? { "server-timing": parts.join(", ") } : {};
}
