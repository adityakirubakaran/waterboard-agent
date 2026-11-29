/**
 * The full-site search index: an Upstash Vector *hybrid* index (dense text-embedding-3-small + BM25),
 * filled by scripts/crawl-site.ts. Upstash embeds the text itself, so both upserts and queries send
 * plain text. The app uses it when UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN are set.
 */
import crypto from "node:crypto";
import { Index, QueryMode } from "@upstash/vector";
import type { Hit } from "./retrieval";
import type { Chunk } from "./types";

export interface VectorMeta {
  [key: string]: unknown;
  url: string;
  title: string;
  heading?: string;
  page?: number;
  format: "html" | "pdf";
  date?: string;
  sourceId: string;
}

/**
 * Tidy a pasted setting: trims spaces and quotes, drops a pasted "NAME=" prefix, and for the URL adds
 * https:// when it is missing (a bare "xyz-vector.upstash.io" is a common copy-paste).
 */
export function cleanSetting(raw: string | undefined, name: string): string {
  let v = (raw ?? "").trim();
  if (v.startsWith(`${name}=`)) v = v.slice(name.length + 1).trim();
  v = v.replace(/^["']|["']$/g, "").trim();
  if (name.endsWith("_URL") && v && !/^https?:\/\//i.test(v)) v = `https://${v}`;
  return v.replace(/\/+$/, "");
}

export function vectorSettings(): { url: string; token: string } {
  return {
    url: cleanSetting(process.env.UPSTASH_VECTOR_REST_URL, "UPSTASH_VECTOR_REST_URL"),
    token: cleanSetting(process.env.UPSTASH_VECTOR_REST_TOKEN, "UPSTASH_VECTOR_REST_TOKEN"),
  };
}

export function vectorConfigured(): boolean {
  const { url, token } = vectorSettings();
  return Boolean(url && token);
}

let client: Index<VectorMeta> | null = null;
export function vectorIndex(): Index<VectorMeta> {
  client ??= new Index<VectorMeta>(vectorSettings());
  return client;
}

/** Stable id for a page: 16 hex characters of a hash of its URL key. */
export function docId(urlKey: string): string {
  return crypto.createHash("sha1").update(urlKey).digest("hex").slice(0, 16);
}

/** The text that gets embedded and stored: a first line naming the page and section, then the passage. */
export function toVectorData(c: { title: string; heading?: string; text: string }): string {
  const head = `${c.title}${c.heading ? ` > ${c.heading}` : ""}`.replace(/\s+/g, " ").slice(0, 300);
  return `${head}\n${c.text}`;
}

export function fromVectorData(data: string): string {
  const i = data.indexOf("\n");
  return i >= 0 ? data.slice(i + 1) : data;
}

export interface VectorSearchOptions {
  /** Also run one search limited to this year's and last year's files (default true). */
  recent?: boolean;
  /** Give up on any single query after this long and use the others (default 4.5 s). */
  timeoutMs?: number;
  /** Metadata filter applied to every query (for example one file: url = '...'). */
  filter?: string;
  /** Filled in with how long each query took (ms; -1 = timed out), for the timing report. */
  stats?: { plainMs: number[]; recentMs?: number; sparseWins?: number };
}

export type VectorSearch = (queries: string[], topK: number, opts?: VectorSearchOptions) => Promise<Hit[]>;

/**
 * Files filed under this year or last (".../2026/...", "...-2026.pdf"). The index holds decades of agendas and
 * notices that repeat the same wording, so without this the current agenda or schedule can lose to a 2014 copy.
 */
export function recentFilter(now = new Date()): string {
  const y = now.getFullYear();
  return `url GLOB '*${y}*' OR url GLOB '*${y - 1}*'`;
}

type QueryResult = { id: string | number; data?: string; metadata?: VectorMeta };

/** After this long without a hybrid result, also send the query keyword-only (0 = never). */
export const QUERY_HEDGE_MS = Number(process.env.QUERY_HEDGE_MS ?? 1500);

/**
 * For the team's search check (/api/search?probe=1): the same query in each mode, timed, with no time limit
 * beyond `capMs`, to see which part of the full-site search is slow.
 */
export async function probeModes(q: string, capMs = 20000) {
  const index = vectorIndex();
  const one = async (mode: QueryMode | "RECENT") => {
    const t0 = performance.now();
    const query = index.query({
      data: q.slice(0, 2000),
      topK: 10,
      includeMetadata: true,
      includeData: false,
      ...(mode === "RECENT" ? { filter: recentFilter() } : { queryMode: mode }),
    });
    const cap = new Promise<"timeout">((r) => setTimeout(() => r("timeout"), capMs));
    try {
      const r = await Promise.race([query, cap]);
      const ms = Math.round(performance.now() - t0);
      return r === "timeout" ? { mode, ms, result: "timed out" } : { mode, ms, results: r.length, top: (r[0]?.metadata as VectorMeta | undefined)?.url };
    } catch (e) {
      return { mode, ms: Math.round(performance.now() - t0), error: String((e as Error)?.message ?? e).slice(0, 200) };
    }
  };
  return Promise.all([one(QueryMode.HYBRID), one(QueryMode.DENSE), one(QueryMode.SPARSE), one("RECENT")]);
}

/** Merge result lists by rank (reciprocal rank fusion). */
export function fuseVectorLists(lists: QueryResult[][]): Hit[] {
  const fused = new Map<string, Hit>();
  for (const list of lists) {
    list.forEach((r, rank) => {
      const m = r.metadata;
      if (!m || !r.data) return;
      const id = String(r.id);
      const prev = fused.get(id);
      if (prev) {
        prev.score += 1 / (60 + rank + 1);
        return;
      }
      const chunk: Chunk = {
        id,
        sourceId: m.sourceId,
        url: m.url,
        title: m.title,
        section: "",
        format: m.format,
        page: m.page,
        heading: m.heading,
        text: fromVectorData(r.data),
        date: m.date,
      };
      fused.set(id, { chunk, score: 1 / (60 + rank + 1) });
    });
  }
  return [...fused.values()].sort((a, b) => b.score - a.score);
}

/**
 * Query the index once per search query, all at once, and merge the lists. A query that is slow or fails is
 * dropped instead of holding up the answer; the search fails only when every query does.
 */
export const upstashSearch: VectorSearch = async (queries, topK, opts = {}) => {
  const index = vectorIndex();
  const timeoutMs = opts.timeoutMs ?? 4500;
  /**
   * One query. If the hybrid query (which first turns the text into an embedding) is not back after
   * QUERY_HEDGE_MS, the same words also go out as a keyword-only (sparse) query, which needs no embedding;
   * whichever answers first is used. Resolves undefined when both run past the time limit.
   */
  const ask = (q: string, filter?: string, record?: (ms: number, sparse: boolean) => void): Promise<QueryResult[] | undefined> =>
    new Promise((resolve, reject) => {
      const q0 = performance.now();
      let done = false;
      let pending = 0;
      let lastError: unknown;
      let hedge: ReturnType<typeof setTimeout> | undefined;
      const finish = (r: QueryResult[] | undefined, sparse: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(hedge);
        record?.(r ? Math.round(performance.now() - q0) : -1, sparse);
        resolve(r);
      };
      const send = (mode?: QueryMode) => {
        pending++;
        index
          .query({
            data: q.slice(0, 2000),
            topK: filter ? 10 : topK,
            includeMetadata: true,
            includeData: true,
            filter,
            ...(mode ? { queryMode: mode } : {}),
          })
          .then((r) => finish(r as QueryResult[], mode === QueryMode.SPARSE))
          .catch((e) => {
            lastError = e;
            if (--pending === 0 && !done) {
              done = true;
              clearTimeout(timer);
              clearTimeout(hedge);
              reject(lastError);
            }
          });
      };
      const timer = setTimeout(() => finish(undefined, false), timeoutMs);
      send();
      if (QUERY_HEDGE_MS > 0) hedge = setTimeout(() => !done && send(QueryMode.SPARSE), QUERY_HEDGE_MS);
    });
  const stats = opts.stats;
  let recorded = false;
  const plainRec = (ms: number, sparse: boolean) => {
    stats?.plainMs.push(ms);
    if (stats && sparse) stats.sparseWins = (stats.sparseWins ?? 0) + 1;
  };
  const recentRec = (ms: number) => {
    if (stats && !recorded) stats.recentMs = ms;
    recorded = true;
  };
  const settled = await Promise.allSettled([
    ...queries.map((q) => (opts.filter ? ask(q, opts.filter, plainRec).then((r) => r?.slice(0, topK)) : ask(q, undefined, plainRec))),
    // one more search limited to recent files; if the filter is refused or slow, the others still count
    ...(opts.recent === false || opts.filter ? [] : [ask(queries[1] ?? queries[0], recentFilter(), recentRec)]),
  ]);
  const lists = settled.flatMap((s) => (s.status === "fulfilled" && s.value ? [s.value] : []));
  if (!lists.length) {
    const firstError = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    throw firstError ? firstError.reason : new Error(`full-site search timed out after ${timeoutMs} ms`);
  }
  return fuseVectorLists(lists);
};
