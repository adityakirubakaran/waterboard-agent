import crypto from "node:crypto";
import { Redis } from "@upstash/redis";
import { PROMPT_VERSION } from "./prompt";
import type { AgentAnswer, ChatMessage } from "./types";

/**
 * Answers to questions asked before (the starter questions, the common fee and deadline questions) come back
 * at once instead of after a fresh search and model call. The key covers the whole conversation, today's date
 * (answers about deadlines change with the date) and the prompt version. Kept in memory on each server and,
 * when the question log's Upstash Redis is set up, shared there for CACHE_HOURS (default 12).
 */

export type CachedAnswer = Pick<AgentAnswer, "status" | "answer" | "sources" | "followUps" | "options">;

const MAX_LOCAL = 300;
const local = new Map<string, CachedAnswer>();

export function cacheHours(): number {
  return Number(process.env.CACHE_HOURS ?? 12);
}

export function cacheKey(messages: ChatMessage[], today: string): string {
  const norm = messages.map((m) => `${m.role}:${m.content.toLowerCase().replace(/[^a-z0-9$%.@ ]+/g, " ").replace(/\s+/g, " ").trim()}`);
  return "answer:" + crypto.createHash("sha1").update(JSON.stringify([PROMPT_VERSION, today, norm])).digest("hex");
}

function redis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? new Redis({ url, token }) : null;
}

export async function getCached(key: string): Promise<CachedAnswer | undefined> {
  if (cacheHours() <= 0) return undefined;
  const hit = local.get(key);
  if (hit) return hit;
  const r = redis();
  if (!r) return undefined;
  try {
    const v = await Promise.race([
      r.get<CachedAnswer | string>(key),
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 600)),
    ]);
    if (!v) return undefined;
    const ans = typeof v === "string" ? (JSON.parse(v) as CachedAnswer) : v;
    remember(key, ans);
    return ans;
  } catch {
    return undefined;
  }
}

function remember(key: string, ans: CachedAnswer) {
  if (local.size >= MAX_LOCAL) local.delete(local.keys().next().value as string);
  local.set(key, ans);
}

/** Only complete, sourced answers are kept; errors and hand-offs caused by a guardrail are not. */
export async function putCached(key: string, ans: AgentAnswer): Promise<void> {
  if (cacheHours() <= 0 || ans.debug?.guardrail === "answered-without-citation" || ans.debug?.guardrail === "empty-answer") return;
  const value: CachedAnswer = { status: ans.status, answer: ans.answer, sources: ans.sources, followUps: ans.followUps, options: ans.options };
  remember(key, value);
  const r = redis();
  if (!r) return;
  try {
    await r.set(key, JSON.stringify(value), { ex: Math.round(cacheHours() * 3600) });
  } catch (e) {
    console.warn("[cache] save failed:", String(e).slice(0, 160));
  }
}
