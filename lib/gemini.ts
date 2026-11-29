import { GoogleGenAI, type ThinkingConfig } from "@google/genai";

/**
 * Gemini access. The model is called with no tools at all (no Google Search grounding, no URL context,
 * no code execution), so the only material it can draw on is the text we put in the prompt.
 */

export const CHAT_MODEL = process.env.GEMINI_MODEL ?? "gemini-flash-latest";
/** Small, fast model used only to turn the visitor's question into a search query. */
export const REWRITE_MODEL = process.env.GEMINI_REWRITE_MODEL ?? "gemini-flash-lite-latest";
export const EMBED_MODEL = process.env.GEMINI_EMBED_MODEL ?? "gemini-embedding-001";
export const EMBED_DIM = Number(process.env.GEMINI_EMBED_DIM ?? 768);

let client: GoogleGenAI | null = null;
export function gemini(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  // GEMINI_BASE_URL is only for tests (a local fake server); leave it unset in real use.
  const baseUrl = process.env.GEMINI_BASE_URL;
  client ??= new GoogleGenAI({ apiKey, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) });
  return client;
}

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** HTTP status of a Gemini error, when the SDK gives one. */
export function errorStatus(e: unknown): number | undefined {
  const st = (e as { status?: unknown })?.status;
  if (typeof st === "number") return st;
  const m = String((e as Error)?.message ?? e).match(/"code":\s*(\d{3})/);
  return m ? Number(m[1]) : undefined;
}

/** What went wrong, in words a visitor can read (no keys or internals). */
export function describeGeminiError(e: unknown): { status: number; message: string } | undefined {
  const st = errorStatus(e);
  const msg = String((e as Error)?.message ?? e);
  if (st === 401 || st === 403 || /API key|billing|PERMISSION_DENIED/i.test(msg)) {
    return {
      status: 503,
      message: "The assistant's AI service is turned off right now (the Gemini API key was refused). Please try again later.",
    };
  }
  if (st === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
    return { status: 429, message: "The assistant is getting too many questions right now. Please wait a minute and try again." };
  }
  return undefined;
}

/** Retry on rate limits and transient server errors with exponential backoff. Key and billing errors are not retried. */
export async function withRetry<T>(fn: () => Promise<T>, label: string, tries = 5, maxWaitMs = 30000): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const st = errorStatus(e);
      const msg = String((e as Error)?.message ?? e);
      const retryable =
        st !== undefined ? [429, 500, 502, 503, 504].includes(st) : /fetch failed|ECONNRESET|ETIMEDOUT|timed out|socket hang up/i.test(msg);
      if (!retryable || i === tries - 1) break;
      const wait = Math.min(maxWaitMs, 1500 * 2 ** i) + Math.random() * 500;
      console.warn(`[gemini] ${label} failed (${msg.slice(0, 120)}); retrying in ${Math.round(wait)}ms`);
      await sleep(wait);
    }
  }
  throw last;
}

/** Embed up to 100 texts in one call (callers batch). Document texts should start with their page title. */
export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
): Promise<number[][]> {
  const ai = gemini();
  const r = await withRetry(
    () => ai.models.embedContent({ model: EMBED_MODEL, contents: texts, config: { taskType, outputDimensionality: EMBED_DIM } }),
    "embed",
  );
  return (r.embeddings ?? []).map((e) => e.values ?? []);
}

/**
 * How much the model "thinks" before answering. Thinking is the slowest part of a reply, and the answer step
 * mostly reads and quotes excerpts, so it runs low by default. GEMINI_THINKING: minimal | low | medium | high | default.
 * Newer models take a thinking level, older ones (2.5) a token budget; the first form a model refuses is not tried again.
 */
export type ThinkingStyle = "level" | "budget" | "none";

export function thinkingSetting(): string {
  return (process.env.GEMINI_THINKING ?? "low").trim().toLowerCase();
}

const BUDGET: Record<string, number> = { minimal: 0, low: 512, medium: 2048, high: -1 };

export function thinkingConfig(style: ThinkingStyle, setting = thinkingSetting()): ThinkingConfig | undefined {
  if (setting === "default" || style === "none") return undefined;
  if (style === "level") return { thinkingLevel: setting.toUpperCase() as ThinkingConfig["thinkingLevel"] };
  return { thinkingBudget: BUDGET[setting] ?? 512 };
}

const learned = new Map<string, ThinkingStyle>();

function stylesFor(model: string): ThinkingStyle[] {
  const known = learned.get(model);
  if (known) return [known];
  return /(^|-)2\.[05]\b|gemini-2/.test(model) ? ["budget", "none"] : ["level", "budget", "none"];
}

/** True when the API refused the thinking settings (not the request as a whole). */
export function thinkingRefused(e: unknown): boolean {
  const msg = String((e as Error)?.message ?? e);
  return errorStatus(e) === 400 && /think/i.test(msg);
}

/** Run a model call with the lowest thinking setting the model accepts, remembering what worked. */
export async function withThinking<T>(
  model: string,
  call: (cfg: ThinkingConfig | undefined) => Promise<T>,
  setting = thinkingSetting(),
): Promise<T> {
  const styles = stylesFor(model);
  let last: unknown;
  for (const style of styles) {
    try {
      const out = await call(thinkingConfig(style, setting));
      learned.set(model, style);
      return out;
    } catch (e) {
      last = e;
      if (!thinkingRefused(e)) throw e;
      console.warn(`[gemini] ${model} refused thinking style "${style}"; trying the next one`);
    }
  }
  throw last;
}

/** Resolve after `ms` with `fallback`, unless `p` settles first. The slow call keeps running but is ignored. */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([p.catch(() => fallback), t]).finally(() => clearTimeout(timer));
}
