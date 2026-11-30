/**
 * The full-site search index: an Upstash Vector *hybrid* index (dense text-embedding-3-small + BM25),
 * filled by scripts/crawl-site.ts. Upstash embeds the text itself, so both upserts and queries send
 * plain text. The app uses it when UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN are set.
 */
import crypto from "node:crypto";
import { Index, QueryMode } from "@upstash/vector";
import type { Hit } from "./retrieval";
import type { Chunk } from "./types";
import { urlKey } from "./urlKey";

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
  /** Search mode for this call (default QUERY_MODE). */
  mode?: FullSiteMode;
  /** For tests: a stand-in for the Upstash index. */
  index?: Pick<Index<VectorMeta>, "query">;
  /** Filled in with how long each query took (ms; -1 = timed out), for the timing report. */
  stats?: { plainMs: number[]; recentMs?: number; sparseWins?: number /* answered by the dense-only retry */ };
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

/**
 * How the full-site index is queried. Timed on 11/28/2026 (/api/search?probe=1): the dense part answers in
 * about 0.2 s, while the keyword (sparse) part, and so a hybrid query, took 0.05 s to 17 s depending on how
 * common the question's words are ("state water board" is in most of the 1.25M passages). Worse, slow hybrid
 * queries held up the dense queries sent after them, so even "auto" often waited out the time limit.
 *   dense (default): dense only. Keyword matching comes from the saved snapshot, searched with BM25 here.
 *   auto: hybrid and dense together, hybrid if back within HYBRID_GRACE_MS, else dense.
 *   hybrid | sparse: that mode only.
 */
export type FullSiteMode = "auto" | "dense" | "hybrid" | "sparse";
export const QUERY_MODE: FullSiteMode = (["auto", "dense", "hybrid", "sparse"] as const).find(
  (m) => m === (process.env.FULL_SITE_QUERY_MODE ?? "dense").trim().toLowerCase(),
) ?? "dense";
export const HYBRID_GRACE_MS = Number(process.env.HYBRID_GRACE_MS ?? 1200);

/**
 * For the team's search check (/api/search?probe=1): the same query in each mode, timed, with no time limit
 * beyond `capMs`, to see which part of the full-site search is slow.
 */
export async function probeModes(q: string, capMs = 20000) {
  const index = vectorIndex();
  const one = async (mode: QueryMode | "RECENT" | "RECENT_DENSE") => {
    const t0 = performance.now();
    const query = index.query({
      data: q.slice(0, 2000),
      topK: 10,
      includeMetadata: true,
      includeData: false,
      ...(mode === "RECENT" ? { filter: recentFilter() } : mode === "RECENT_DENSE" ? { filter: recentFilter(), queryMode: QueryMode.DENSE } : { queryMode: mode }),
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
  return Promise.all([one(QueryMode.HYBRID), one(QueryMode.DENSE), one(QueryMode.SPARSE), one("RECENT"), one("RECENT_DENSE")]);
}

/** A stored passage as the app's chunk type (undefined when it came back without text or metadata). */
export function recordToChunk(r: QueryResult): Chunk | undefined {
  const m = r.metadata;
  if (!m || !r.data) return undefined;
  return {
    id: String(r.id),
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
}

/** Merge result lists by rank (reciprocal rank fusion). */
export function fuseVectorLists(lists: QueryResult[][]): Hit[] {
  const fused = new Map<string, Hit>();
  for (const list of lists) {
    list.forEach((r, rank) => {
      const id = String(r.id);
      const prev = fused.get(id);
      if (prev) {
        prev.score += 1 / (60 + rank + 1);
        return;
      }
      const chunk = recordToChunk(r);
      if (chunk) fused.set(id, { chunk, score: 1 / (60 + rank + 1) });
    });
  }
  return [...fused.values()].sort((a, b) => b.score - a.score);
}

/** Every stored passage of one file, in reading order. */
export type DocFetch = (url: string, max?: number) => Promise<Hit[]>;

/**
 * Read a file's passages by id instead of by similarity. Passage ids are the file's id plus a running number
 * ("3f2a...-1", "3f2a...-2"), so one range request with that prefix returns the whole file. A similarity search
 * limited to one file (a metadata filter) is not reliable for this: Upstash falls back to filtering the
 * nearest passages after the search when a filter matches few of the 1.3 million passages, and then often
 * returns nothing at all (seen on 11/30/2026 for "what changed" questions about Order R3-2024-0001).
 */
export const upstashDocFetch: DocFetch = async (url, max = 200) => {
  const prefix = `${docId(urlKey(url))}-`;
  const r = await vectorIndex().range({ cursor: 0, limit: max, prefix, includeData: true, includeMetadata: true });
  const n = (id: string | number) => Number(String(id).slice(prefix.length)) || 0;
  return (r.vectors as QueryResult[])
    .sort((a, b) => n(a.id) - n(b.id))
    .flatMap((v) => {
      const chunk = recordToChunk(v);
      return chunk ? [{ chunk, score: 0 }] : [];
    });
};

/**
 * Query the index once per search query, all at once, and merge the lists. A query that is slow or fails is
 * dropped instead of holding up the answer; the search fails only when every query does.
 */
export const upstashSearch: VectorSearch = async (queries, topK, opts = {}) => {
  const index = opts.index ?? vectorIndex();
  const fullMode = opts.mode ?? QUERY_MODE;
  const timeoutMs = opts.timeoutMs ?? 4500;
  /**
   * One query (see QUERY_MODE). Resolves undefined when nothing usable is back within the time limit, and
   * rejects only when every request for it failed.
   */
  const ask = (q: string, filter?: string, record?: (ms: number, dense: boolean) => void): Promise<QueryResult[] | undefined> =>
    new Promise((resolve, reject) => {
      const q0 = performance.now();
      let done = false;
      let pending = 0;
      let lastError: unknown;
      let denseResult: QueryResult[] | undefined;
      let grace: ReturnType<typeof setTimeout> | undefined;
      const finish = (r: QueryResult[] | undefined, dense: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(grace);
        record?.(r ? Math.round(performance.now() - q0) : -1, dense);
        resolve(r);
      };
      const failed = (e: unknown) => {
        lastError = e;
        if (denseResult) return finish(denseResult, true);
        if (--pending === 0 && !done) {
          done = true;
          clearTimeout(timer);
          clearTimeout(grace);
          reject(lastError);
        }
      };
      const send = (mode: QueryMode) => {
        pending++;
        return index
          .query({ data: q.slice(0, 2000), topK: filter ? 10 : topK, includeMetadata: true, includeData: true, filter, queryMode: mode })
          .then((r) => {
            pending--;
            return r as QueryResult[];
          }, (e) => {
            failed(e);
            return undefined;
          });
      };
      const timer = setTimeout(() => finish(denseResult, true), timeoutMs);
      if (fullMode !== "auto") {
        const mode = { dense: QueryMode.DENSE, hybrid: QueryMode.HYBRID, sparse: QueryMode.SPARSE }[fullMode];
        void send(mode).then((r) => r && finish(r, mode === QueryMode.DENSE));
        return;
      }
      // auto: hybrid if it is back within the grace period, else dense
      let hybridFailed = false;
      void send(QueryMode.HYBRID).then((r) => (r ? finish(r, false) : (hybridFailed = true)));
      void send(QueryMode.DENSE).then((r) => {
        if (!r) return;
        denseResult = r;
        if (hybridFailed || performance.now() - q0 >= HYBRID_GRACE_MS) finish(r, true);
      });
      grace = setTimeout(() => denseResult && finish(denseResult, true), HYBRID_GRACE_MS);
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
