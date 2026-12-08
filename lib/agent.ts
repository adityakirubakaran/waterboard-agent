import type { AgentAnswer, AnswerStatus, ChatMessage, CitedSource } from "./types";
import { corpusAvailable, loadCorpus, normalize, rankWithin, retrieve, type Corpus, type Hit } from "./retrieval";
import { upstashDocFetch, upstashSearch, vectorConfigured, type DocFetch, type VectorSearch } from "./vectorStore";
import { orderFiles } from "./orderFiles";
import { tableRowsOnTopic } from "./tables";
import { labelVersions } from "./versions";
import { COMMENT_QUESTION, commentHits, lookupComments, openItems } from "./comments";
import { CONTACT_QUESTION, contactHit } from "./contacts";
import { lookupMeetings, MEETING_QUESTION, meetingHits } from "./meetings";
import { officialTermsQuery } from "./queryTerms";
import { CHAT_MODEL, REWRITE_MODEL, embedTexts, errorStatus, gemini, withThinking, withTimeout } from "./gemini";
import { CONTACT_PAGE, REGIONAL_MAP, RESPONSE_SCHEMA, REWRITE_INSTRUCTION, systemInstruction } from "./prompt";
import { cardHit, matchPrograms } from "./programs";
import { AnswerStream } from "./streamAnswer";
import {
  CHANGE_QUERIES,
  COMPARE_QUESTION,
  conversationOrders,
  findFlowMgd,
  findInvoiceNumbers,
  findWdid,
  findWdidsTyped,
  flowTyped,
  orderFilter,
  supersededOrder,
  type OrderRef,
} from "./documents";
import { FEE_WORDS, NPDES_FEE_CONTEXT, feeEstimateHit, feeMethodHit, surchargesFromText } from "./fees";
import { invoiceHit, lookupInvoices } from "./invoices";

export const MAX_QUESTION_CHARS = 1000;
export const MAX_TURNS = 12;

/** Time limits (ms). A slow step is cut short and the answer goes ahead with what is already in hand. */
export const REWRITE_TIMEOUT_MS = Number(process.env.REWRITE_TIMEOUT_MS ?? 2500);
// The full-site index's keyword part can take up to 17 s (see QUERY_MODE in lib/vectorStore.ts), so queries
// go dense-only; after this long the answer goes ahead with whatever is back.
export const SEARCH_TIMEOUT_MS = Number(process.env.SEARCH_TIMEOUT_MS ?? 4500);

/** Model used when the main model is busy or down, so the visitor still gets an answer. */
export const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL ?? REWRITE_MODEL;

/**
 * A model call: takes the system prompt and the conversation, returns raw JSON text. Swappable in tests.
 * When `onText` is given, pieces of the reply are passed to it as they arrive.
 */
export type ModelCall = (
  system: string,
  contents: { role: "user" | "model"; text: string }[],
  onText?: (piece: string) => void,
) => Promise<{ text: string; model?: string }>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const transient = (e: unknown) => {
  const st = errorStatus(e);
  return st === undefined
    ? /fetch failed|ECONNRESET|ETIMEDOUT|timed out|socket hang up|terminated/i.test(String((e as Error)?.message ?? e))
    : [429, 500, 502, 503, 504].includes(st);
};

export const geminiCall: ModelCall = async (system, contents, onText) => {
  const ai = gemini();
  let emitted = false;
  const run = (model: string) =>
    withThinking(model, async (thinkingConfig) => {
      const request = {
        model,
        contents: contents.map((c) => ({ role: c.role, parts: [{ text: c.text }] })),
        config: {
          systemInstruction: system,
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: RESPONSE_SCHEMA,
          ...(thinkingConfig ? { thinkingConfig } : {}),
          // No `tools`: the model cannot search the web, open URLs or run code.
        },
      };
      if (!onText) {
        const res = await ai.models.generateContent(request);
        return { text: res.text ?? "", model: res.modelVersion ?? model };
      }
      const stream = await ai.models.generateContentStream(request);
      let text = "";
      let version: string | undefined;
      for await (const chunk of stream) {
        const piece = chunk.text ?? "";
        version ??= chunk.modelVersion;
        if (!piece) continue;
        text += piece;
        emitted = true;
        onText(piece);
      }
      return { text, model: version ?? model };
    });

  // One quick retry, then the fallback model. Never retry once text has been shown (it would repeat).
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await run(CHAT_MODEL);
    } catch (e) {
      if (emitted || !transient(e)) throw e;
      console.warn(`[agent] ${CHAT_MODEL} failed (${String((e as Error)?.message ?? e).slice(0, 120)})`);
      if (attempt === 0) await sleep(800);
    }
  }
  if (FALLBACK_MODEL && FALLBACK_MODEL !== CHAT_MODEL) {
    console.warn(`[agent] answering with the fallback model ${FALLBACK_MODEL}`);
    return run(FALLBACK_MODEL);
  }
  return run(CHAT_MODEL);
};

/** Turns the conversation into up to three standalone search queries in the site's own terms. Search only; it never answers. */
export type QueryRewriter = (messages: ChatMessage[]) => Promise<string[] | undefined>;

export const geminiRewrite: QueryRewriter = async (messages) => {
  if (process.env.QUERY_REWRITE === "off") return undefined;
  const ai = gemini();
  const convo = messages
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Visitor" : "Assistant"}: ${m.content.slice(0, 600)}`)
    .join("\n");
  const res = await withThinking(
    REWRITE_MODEL,
    (thinkingConfig) =>
      ai.models.generateContent({
        model: REWRITE_MODEL,
        contents: [{ role: "user", parts: [{ text: convo }] }],
        config: {
          systemInstruction: REWRITE_INSTRUCTION,
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: { queries: { type: "array", items: { type: "string" } } },
            required: ["queries"],
          },
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      }),
    "minimal",
  );
  const parsed = JSON.parse(res.text ?? "{}");
  const qs = (Array.isArray(parsed.queries) ? parsed.queries : [parsed.query])
    .map((q: unknown) => String(q ?? "").trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 3);
  return qs.length ? qs : undefined;
};

export function todayPacific(d = new Date()): string {
  return d.toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/** For follow-ups ("what about Grade III?") search with the previous question too. */
export function retrievalQuery(messages: ChatMessage[]): string {
  const users = messages.filter((m) => m.role === "user").map((m) => m.content);
  const last = users[users.length - 1] ?? "";
  const prev = users[users.length - 2];
  return prev && last.split(/\s+/).length < 12 ? `${prev}\n${last}` : last;
}

function sourceLink(hit: Hit): CitedSource {
  const c = hit.chunk;
  const url = c.format === "pdf" && c.page && c.page > 1 ? `${c.url}#page=${c.page}` : c.url;
  const title = c.sourceId === "program-directory" ? c.title.replace(/ \(program directory\)$/, "") : c.title;
  return { title, url, page: c.format === "pdf" ? c.page : undefined, sourceId: c.sourceId };
}

/** The year a passage dates from: the date printed on it, else a /2021/ folder in its address. */
export function passageYear(h: Hit, corpus?: Corpus): number | undefined {
  const date = h.chunk.date ?? corpus?.sourcesById.get(h.chunk.sourceId)?.pageLastUpdated;
  const fromDate = date?.match(/\b(19|20)\d{2}\b/)?.[0];
  if (fromDate) return Number(fromDate);
  const fromUrl = h.chunk.url.match(/\/((?:19|20)\d{2})\//)?.[1];
  return fromUrl ? Number(fromUrl) : undefined;
}

export function formatExcerpts(corpus: Corpus | undefined, hits: Hit[]): string {
  const years = hits.map((h) => passageYear(h, corpus));
  const newest = Math.max(0, ...years.filter((y): y is number => y !== undefined));
  return hits
    .map((h, i) => {
      const c = h.chunk;
      const date = c.date ?? corpus?.sourcesById.get(c.sourceId)?.pageLastUpdated;
      const directory = c.sourceId === "program-directory";
      const where = directory
        ? "program directory"
        : c.format === "pdf"
          ? `PDF, page ${c.page ?? 1}`
          : /\.docx?$/i.test(c.url)
            ? "Word document"
            : /\.xls[xm]?$/i.test(c.url)
              ? "spreadsheet"
              : "web page";
      const dated = date && !directory ? `; date printed on it: ${date}` : "";
      const y = years[i];
      const older = y !== undefined && newest - y >= 2 ? `\nOLDER DOCUMENT (${y}): newer excerpts in this set win for contacts, addresses, ways to submit and deadlines.` : "";
      const heading = c.heading ? `\nSection: ${c.heading}` : "";
      const version = c.version ? `\nVERSION: ${c.version}` : "";
      return `[E${i + 1}] ${c.title} (${where}${dated})\nLink: ${c.url}${heading}${version}${older}\n${c.text}`;
    })
    .join("\n\n---\n\n");
}

const URL_RE = /\bhttps?:\/\/[^\s)\]>"']+/gi;

/** Remove any web address the model typed that is not one of our sources or fixed referrals. */
export function stripUnknownUrls(answer: string, allowed: Set<string>): { text: string; removed: string[] } {
  const removed: string[] = [];
  const text = answer.replace(URL_RE, (u) => {
    const clean = u.replace(/[.,;:]+$/, "");
    const base = clean.split("#")[0];
    if (allowed.has(base) || allowed.has(base.replace(/\/$/, ""))) return u;
    removed.push(clean);
    return "";
  });
  return { text: text.replace(/\(\s*\)/g, "").replace(/ {2,}/g, " ").trim(), removed };
}

export function handoffText(): string {
  return (
    "I couldn't find that in the pages I was given, so I don't want to guess. " +
    "Please check with Water Boards staff through the Contact Us page, or use the regional board map to find your local office."
  );
}

const FIXED_REFERRALS: CitedSource[] = [
  { title: "Water Boards Contact Us page", url: CONTACT_PAGE, sourceId: "referral" },
  { title: "Regional board map", url: REGIONAL_MAP, sourceId: "referral" },
];

export interface Timings {
  rewriteMs?: number;
  fullAMs?: number;
  fullBMs?: number;
  /** Each full-site query's time in ms (-1 = cut off), and the recent-files query's. */
  queryMs?: number[];
  recentMs?: number;
  /** Queries answered by the dense-only result because the hybrid one was slow. */
  sparseWins?: number;
  feeDrillMs?: number;
  /** Searches inside the permits or orders named in the conversation, and how many passages they added. */
  docMs?: number;
  docRows?: number;
  /** Passages read by id from the named orders' files (the whole file, not a similarity search). */
  docRead?: number;
  /** Spreadsheet rows moved down because the question is not about that table, or an older copy of it. */
  tableRowsDropped?: number;
  /** Passages labelled as a draft, an older year or the newest version of a yearly document. */
  versionLabels?: number;
  /** Live read of the Documents for Public Comment page, and how many comment periods were open. */
  commentsMs?: number;
  commentsOpen?: number;
  /** Live read of the Board Meeting Calendar (and the SGMA meetings page for groundwater questions). */
  meetingsMs?: number;
  meetingCalendars?: string[];
  /** The live invoice lookup. */
  invoiceMs?: number;
  /** The search inside the matched programs' own pages, and how many of its passages were added. */
  programMs?: number;
  programRows?: number;
  searchMs?: number;
  firstTextMs?: number;
  answerMs?: number;
  totalMs?: number;
}

export interface AnswerOptions {
  corpus?: Corpus;
  model?: ModelCall;
  embedQuery?: (q: string) => Promise<Float32Array | undefined>;
  /** Query rewriting before search; pass false to search with the visitor's words only. */
  rewrite?: QueryRewriter | false;
  /** Full-site index search; defaults to Upstash Vector when it is configured. Pass false to skip it. */
  vectorSearch?: VectorSearch | false;
  /** Reading a whole file from the full-site index by id (a named permit, a fee schedule); same default. */
  docFetch?: DocFetch | false;
  /** Live read of the Documents for Public Comment page for comment-period questions. Pass false to skip it. */
  commentLookup?: typeof lookupComments | false;
  /** Live read of the meeting calendars for questions about meetings, hearings, workshops or office hours. Pass false to skip it. */
  meetingLookup?: typeof lookupMeetings | false;
  /** Program directory cards (where to apply, who to contact) alongside the search results; default true. */
  programCards?: boolean;
  /** Live lookup in the public fee invoice search; pass false to skip it (tests), or a stand-in. */
  invoiceLookup?: typeof lookupInvoices | false;
  today?: string;
  k?: number;
  /** Streaming: called with each new piece of answer text as the model writes it. */
  onDelta?: (text: string) => void;
  /** Progress for the chat ("searching", "writing"). */
  onStage?: (stage: "searching" | "writing") => void;
}

export const geminiEmbedQuery = async (q: string): Promise<Float32Array | undefined> => {
  try {
    const [v] = await embedTexts([q], "RETRIEVAL_QUERY");
    return v?.length ? normalize(v) : undefined;
  } catch (e) {
    console.warn("[agent] query embedding failed, using keyword search only:", String(e).slice(0, 200));
    return undefined;
  }
};

/** Same passage from both stores (or twice from one) counts once. */
export function passageKey(h: Hit): string {
  return `${h.chunk.url.split("#")[0].replace(/\/$/, "")}|${h.chunk.page ?? ""}|${h.chunk.text.slice(0, 120)}`;
}

/**
 * Merge ranked lists by reciprocal rank, then keep at most `perSource` passages per page and `k` in all.
 * `weights` (one per list, default 1) lets one store count for more than another.
 */
export function mergeHits(lists: Hit[][], k: number, perSource = 3, weights: number[] = []): Hit[] {
  const fused = new Map<string, Hit>();
  for (const [li, list] of lists.entries()) {
    const w = weights[li] ?? 1;
    list.forEach((h, rank) => {
      const key = passageKey(h);
      const prev = fused.get(key);
      const add = w / (60 + rank + 1);
      if (prev) prev.score += add;
      else fused.set(key, { ...h, score: add });
    });
  }
  const perPage = new Map<string, number>();
  const out: Hit[] = [];
  for (const h of [...fused.values()].sort((a, b) => b.score - a.score)) {
    const page = h.chunk.url.split("#")[0];
    const n = perPage.get(page) ?? 0;
    if (n >= perSource) continue;
    perPage.set(page, n + 1);
    out.push(h);
    if (out.length >= k) break;
  }
  return out;
}

/**
 * The saved snapshot is a small, older subset of the full-site index, so most of its passages are in both.
 * Counted at full weight, a page in both stores always outranked a page only the full-site index has (for
 * example the current wastewater fee schedule), and the newer page never reached the model.
 */
export const SNAPSHOT_WEIGHT = 0.5;
export const EXCERPTS = 14;

export interface SearchResult {
  queries: string[];
  fullSite?: Hit[];
  fullSiteError?: string;
  snapshot?: Hit[];
  hits: Hit[];
  timings: Timings;
  /** Orders named in the conversation and the passages found inside them. */
  docs?: { orders: OrderRef[]; previous?: OrderRef; rows: Hit[]; currentRows: Hit[] };
  /** The visitor is asking what a wastewater / NPDES permit costs. */
  feeAsk?: boolean;
}

/**
 * Search both stores with the visitor's words, the site's own vocabulary and the rewritten queries.
 * The first search starts right away, while the small model rewrites the question; the rewritten queries
 * are then searched too, so the rewrite no longer has to finish before any search can begin.
 */
export async function searchAll(convo: ChatMessage[], opts: AnswerOptions & { corpus?: Corpus } = {}): Promise<SearchResult> {
  const t0 = performance.now();
  const corpus = opts.corpus;
  const base = retrievalQuery(convo);
  const official = officialTermsQuery(convo.filter((m) => m.role === "user").pop()?.content ?? base);
  const first = [...new Set([base, ...(official ? [official] : [])])];
  const timings: Timings = {};
  const out: SearchResult = { queries: first, hits: [], timings };

  const search = opts.vectorSearch === false ? undefined : opts.vectorSearch ?? (vectorConfigured() ? upstashSearch : undefined);
  const errors: string[] = [];
  const stats = { plainMs: [] as number[], recentMs: undefined as number | undefined, sparseWins: undefined as number | undefined };
  const full = (qs: string[], recent: boolean) =>
    search
      ? search(qs, 20, { recent, timeoutMs: SEARCH_TIMEOUT_MS, stats }).catch((e) => {
          errors.push(String((e as Error)?.message ?? e).slice(0, 300));
          return undefined;
        })
      : Promise.resolve(undefined);

  const a0 = performance.now();
  const fullA = full(first, true).then((r) => {
    timings.fullAMs = Math.round(performance.now() - a0);
    return r;
  });

  // Fee questions: a fee schedule is one long table, and the row asked about can rank far below the table's
  // other rows. When the first search turns up a fee schedule, search inside it for the best rows, while the
  // rest of the search is still running.
  const lastQ = convo.filter((m) => m.role === "user").pop()?.content ?? "";

  // Permits and orders named in the conversation (R3-2024-0001): search inside those files too, and for
  // "what changed" inside the order it replaced. Filtered queries take about 0.2 s and start now.
  const userText = convo.filter((m) => m.role === "user").map((m) => m.content);
  const lastTwo = userText.slice(-2).join(" ");
  out.feeAsk = FEE_WORDS.test(lastTwo) && NPDES_FEE_CONTEXT.test(userText.join(" "));
  const orders = conversationOrders(convo);
  const fetchDoc = !search || opts.docFetch === false ? undefined : opts.docFetch ?? (vectorConfigured() ? upstashDocFetch : undefined);
  const docsP = search && orders.length ? searchOrders(search, fetchDoc, orders, lastQ, COMPARE_QUESTION.test(lastQ), out.feeAsk, timings) : undefined;
  const drill: Promise<Hit[]> =
    search && FEE_QUESTION.test(lastQ)
      ? fullA.then(async (a) => {
          const feeDocs = [...new Set((a ?? []).slice(0, 8).map((h) => h.chunk.url.split("#")[0]))].filter((u) => FEE_DOC.test(u)).slice(0, 2);
          if (!feeDocs.length) return [];
          const d0 = performance.now();
          // the filtered search finds rows that mean the same thing; reading the whole schedule by id and
          // scoring its rows by keyword finds the exact row even when the filtered search comes back empty
          const q = official ?? base;
          const inDoc = await Promise.all(
            feeDocs.map((u) =>
              Promise.all([
                search([q], 3, { filter: `url = '${u.replace(/'/g, "\\'")}'`, timeoutMs: 5000 }).catch(() => [] as Hit[]),
                fetchDoc ? withTimeout(fetchDoc(u, 200).then((all) => rankWithin(all, [q], 3)), 4000, [] as Hit[]) : Promise.resolve([] as Hit[]),
              ]).then(([a, b]) => [...a, ...b]),
            ),
          );
          timings.feeDrillMs = Math.round(performance.now() - d0);
          return inDoc.flat();
        })
      : Promise.resolve([]);

  // Program pages: the dense search is weak on exact wording (a Grade II exam fee, the names of the four
  // application packages), and NPDES orders that mention the same words crowd out the one form that has the
  // answer. A question that clearly belongs to a program is also searched inside that program's own pages,
  // where the form or fact sheet has little competition. A filtered query takes about 0.2 s and starts now.
  const userTurns = convo.filter((m) => m.role === "user").map((m) => m.content);
  const scopes = search && opts.programCards !== false ? matchPrograms(userTurns, [], PROGRAM_SCOPES) : [];
  const p0 = performance.now();
  const inPrograms: Promise<Hit[]> =
    search && scopes.length
      ? Promise.all(
          scopes.map((p) => search([base], 4, { filter: programFilter(p.searchPaths ?? p.paths), timeoutMs: 3000 }).catch(() => [] as Hit[])),
        ).then((found) => {
          timings.programMs = Math.round(performance.now() - p0);
          return mergeHits(found, 6, 2);
        })
      : Promise.resolve([]);

  let rewritten: string[] | undefined;
  if (opts.rewrite !== false) {
    const r0 = performance.now();
    rewritten = await withTimeout(
      (opts.rewrite ?? geminiRewrite)(convo).catch((e) => {
        console.warn("[agent] query rewrite failed, searching with the visitor's words:", String(e).slice(0, 200));
        return undefined;
      }),
      REWRITE_TIMEOUT_MS,
      undefined,
    );
    timings.rewriteMs = Math.round(performance.now() - r0);
  }
  const extra = (rewritten ?? []).filter((q) => !first.includes(q));
  const b0 = performance.now();
  const fullB = extra.length
    ? full(extra, false).then((r) => {
        timings.fullBMs = Math.round(performance.now() - b0);
        return r;
      })
    : Promise.resolve(undefined);
  out.queries = [...first, ...extra];

  // the snapshot is searched on this machine while the full-site queries are in flight
  let snapshot: Hit[] | undefined;
  if (corpus) {
    const queryVector = corpus.vectors ? await (opts.embedQuery ?? geminiEmbedQuery)(rewritten?.[0] ?? base) : undefined;
    snapshot = retrieve(corpus, out.queries, { k: 40, perSource: 3, queryVector });
  }
  const [a, b] = await Promise.all([fullA, fullB]);
  const fullLists = [a, b].filter((x): x is Hit[] => Boolean(x));
  let fullSite = fullLists.length ? mergeHits(fullLists, 40, 6) : undefined;
  // Spreadsheet rows ("County: FRESNO; Water System Name: ...") match any question that names a place. Keep
  // them only when the question is about that table, and only from its newest monthly copy.
  if (fullSite) {
    const t = tableRowsOnTopic(fullSite, userText.join(" "));
    fullSite = t.hits;
    if (t.dropped) timings.tableRowsDropped = t.dropped;
  }
  if (search && !fullSite && errors.length) {
    out.fullSiteError = errors[0];
    console.warn("[agent] full-site search failed, using the snapshot only:", out.fullSiteError);
  }
  out.snapshot = snapshot;
  out.fullSite = fullSite;

  const lists: Hit[][] = [];
  const weights: number[] = [];
  if (fullSite) {
    lists.push(fullSite);
    weights.push(1);
  }
  if (snapshot) {
    lists.push(snapshot);
    weights.push(fullSite ? SNAPSHOT_WEIGHT : 1);
  }
  let hits = mergeHits(lists, opts.k ?? EXCERPTS, 3, weights);

  const rows = (await drill).filter((h) => !hits.some((x) => passageKey(x) === passageKey(h)));
  if (rows.length) hits = mergeHits([rows.slice(0, 4), hits], opts.k ?? EXCERPTS, 4, [1, 1]);

  const have = new Set(hits.map(passageKey));
  const progRows = (await inPrograms).filter((h) => !have.has(passageKey(h))).slice(0, PROGRAM_ROWS);
  if (progRows.length) {
    hits = mergeHits([progRows, hits], opts.k ?? EXCERPTS, 4, [1, 1]);
    timings.programRows = progRows.length;
  }

  // Passages from inside the named orders go first: they are the documents the visitor asked about. They are
  // added after the merges above, which keep at most 4 passages per file and would cut a comparison short.
  const docs = docsP ? await docsP : undefined;
  if (docs?.rows.length) {
    const keys = new Set(docs.rows.map(passageKey));
    const k = (opts.k ?? EXCERPTS) + (docs.previous ? 2 : 0);
    hits = [...docs.rows, ...hits.filter((h) => !keys.has(passageKey(h)))].slice(0, Math.max(k, docs.rows.length));
    timings.docRows = docs.rows.length;
  }
  // drafts, older years and the newest version of yearly documents (Intended Use Plans, fee schedules)
  const versions = labelVersions(hits, lastQ);
  hits = versions.hits;
  if (versions.labelled) timings.versionLabels = versions.labelled;
  out.docs = docs;
  out.hits = hits;
  if (stats.plainMs.length) timings.queryMs = stats.plainMs;
  if (stats.recentMs !== undefined) timings.recentMs = stats.recentMs;
  if (stats.sparseWins) timings.sparseWins = stats.sparseWins;
  timings.searchMs = Math.round(performance.now() - t0);
  return out;
}

/** Label a passage with the order it comes from, so the model can tell the current order from the old one. */
function labelled(h: Hit, label: string): Hit {
  return { ...h, chunk: { ...h.chunk, heading: h.chunk.heading ? `${label}; ${h.chunk.heading}` : label } };
}

/** Words of the passages that set a permit's limits, its account of the order it replaced, and its fee facts. */
const LIMIT_TERMS = "effluent limitations average monthly maximum daily instantaneous final effluent limitations table";
const CHANGE_TERMS = "previous Order supersedes superseded changes new not retained removed backsliding reissuance";
const FEE_FACT_TERMS = "permitted flow design flow capacity MGD WDID approved pretreatment program recycled water production";

/**
 * Read the files of the orders named in the conversation and pick the passages that answer the question.
 *
 * Each named order's file is read whole from the index by id (data/orders.json says which files hold it), and
 * its passages are scored by keyword, so the permit is found every time, whatever the question's wording.
 * For "what changed" questions the order it replaced is found in its own words ("this Order supersedes Order
 * R3 - 2014 - 0033") and read the same way, so the answer can set the two orders' limits side by side. A
 * similarity search limited to the order's files still runs alongside (and alone when the order is not in
 * data/orders.json), but it is not relied on: with a filter that matches so few passages it often returns none.
 */
async function searchOrders(
  search: VectorSearch,
  fetchDoc: DocFetch | undefined,
  orders: OrderRef[],
  question: string,
  compare: boolean,
  feeAsk: boolean,
  timings: Timings,
): Promise<NonNullable<SearchResult["docs"]>> {
  const d0 = performance.now();
  const dense = (o: OrderRef, qs: string[], k: number) =>
    search(qs, k, { filter: orderFilter(o), timeoutMs: 4000 })
      .then((r) => r.slice(0, k * Math.max(1, qs.length)))
      .catch(() => [] as Hit[]);
  const read = async (o: OrderRef): Promise<Hit[]> => {
    if (!fetchDoc) return [];
    const files = orderFiles(o);
    const parts = await Promise.all(files.map((f) => withTimeout(fetchDoc(f.url, Math.min(200, f.passages + 5)), 4000, [] as Hit[])));
    return parts.flat();
  };
  const current = orders[0];
  const [all, asked, other] = await Promise.all([
    read(current),
    dense(current, [question], compare ? 3 : 4),
    orders[1] && !compare ? dense(orders[1], [question], 3) : Promise.resolve([] as Hit[]),
  ]);
  let passagesRead = all.length;

  let previous: OrderRef | undefined;
  let before: Hit[] = [];
  let changes: Hit[] = [];
  let feeFacts: Hit[] = [];
  if (all.length) {
    if (compare) previous = supersededOrder(all.map((h) => h.chunk.text), current);
    // the first passage names the discharger, the order and its dates
    const prevWords = previous ? ` ${previous.id} ${previous.year}-${previous.num}` : "";
    if (compare) changes = rankWithin(all, [CHANGE_TERMS + prevWords, LIMIT_TERMS], 3);
    if (feeAsk) feeFacts = rankWithin(all, [FEE_FACT_TERMS], 3);
  } else {
    const [c, f] = await Promise.all([
      compare ? dense(current, CHANGE_QUERIES, 2) : Promise.resolve([] as Hit[]),
      feeAsk ? dense(current, [FEE_FACT_TERMS], 4) : Promise.resolve([] as Hit[]),
    ]);
    changes = c;
    feeFacts = f;
    if (compare) previous = supersededOrder([...asked, ...c, ...f].map((h) => h.chunk.text), current);
  }
  const currentRows = all.length ? all : [...asked, ...changes, ...feeFacts];
  if (compare) {
    previous ??= orders[1]?.id !== current.id ? orders[1] : undefined;
    if (previous) {
      const prevAll = await read(previous);
      passagesRead += prevAll.length;
      before = prevAll.length
        ? [...prevAll.slice(0, 1), ...rankWithin(prevAll, [question, LIMIT_TERMS], 2)]
        : await dense(previous, [question, "effluent limitations and requirements"], 3);
    }
  }

  const seen = new Set<string>();
  const rows: Hit[] = [];
  const add = (list: Hit[], label: string, max: number) => {
    let n = 0;
    for (const h of list) {
      const key = passageKey(h);
      if (seen.has(key) || n >= max) continue;
      seen.add(key);
      rows.push(labelled(h, label));
      n++;
    }
  };
  const isCurrent = compare ? `From Order ${current.id}, the current order` : `From Order ${current.id}`;
  const askedHere = all.length ? rankWithin(all, [question], compare ? 2 : 3) : [];
  // for "what changed", the order's account of the old order and its limits come before other matches
  add(compare ? [...all.slice(0, 1), ...changes, ...asked, ...askedHere] : [...all.slice(0, 1), ...asked, ...askedHere], isCurrent, compare ? 8 : 5);
  add(feeFacts, isCurrent, 2);
  if (previous) add(before, `From Order ${previous.id}, the order that ${current.id} replaced`, 5);
  if (other.length) add(other, `From Order ${orders[1].id}`, 2);
  timings.docMs = Math.round(performance.now() - d0);
  if (passagesRead) timings.docRead = passagesRead;
  return { orders, previous, rows, currentRows };
}

/** How many matched programs get their own search, and how many of its passages can join the excerpts. */
export const PROGRAM_SCOPES = 2;
export const PROGRAM_ROWS = 3;

/** Upstash metadata filter for pages under any of a program's paths. */
export function programFilter(paths: string[]): string {
  return paths.map((p) => `url GLOB '*${p.replace(/['*?[\]]/g, "")}*'`).join(" OR ");
}

/** Questions about how much something costs, and files that look like fee schedules. */
export const FEE_QUESTION = /\b(fees?|costs?|how much|price|charge[sd]?|pay)\b/i;
export const FEE_DOC = /fee/i;

const STATUSES: AnswerStatus[] = ["answered", "not_found", "clarify", "out_of_scope"];

/** Short, clean strings from a model list (follow-up questions or answer choices). */
export function cleanList(v: unknown, max: number, maxLen = 90): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of v) {
    const s = String(x ?? "")
      .replace(/\[E\d+\]/g, "")
      .replace(URL_RE, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!s || s.length > maxLen || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

export async function answerQuestion(messages: ChatMessage[], opts: AnswerOptions = {}): Promise<AgentAnswer> {
  const t0 = performance.now();
  const corpus = opts.corpus ?? (corpusAvailable() ? loadCorpus() : undefined);
  const model = opts.model ?? geminiCall;
  const convo = messages.slice(-MAX_TURNS);
  const question = convo[convo.length - 1]?.content?.trim() ?? "";

  opts.onStage?.("searching");
  const userTurns = convo.filter((m) => m.role === "user").map((m) => m.content);
  const typed = userTurns.join("\n");
  const today = opts.today ?? todayPacific();
  // an invoice number or WDID the visitor typed: look it up in the public invoice search while we search
  const lookup = opts.invoiceLookup === false ? undefined : (opts.invoiceLookup ?? lookupInvoices);
  const typedInvoice = findInvoiceNumbers(userTurns[userTurns.length - 1] ?? "")[0] ?? findInvoiceNumbers(typed)[0];
  const typedWdid = findWdidsTyped(typed)[0];
  const i0 = performance.now();
  const earlyLookup =
    lookup && (typedInvoice || typedWdid) ? lookup(typedInvoice ? { invoiceNo: typedInvoice } : { wdid: typedWdid }) : undefined;
  // comment periods: read the live Documents for Public Comment page while we search
  const recentTurns = userTurns.slice(-2).join("\n");
  const commentLookup = opts.commentLookup === false ? undefined : (opts.commentLookup ?? lookupComments);
  const c0 = performance.now();
  const commentsP = commentLookup && COMMENT_QUESTION.test(recentTurns) ? commentLookup() : undefined;
  // meetings, hearings, workshops, office hours: read the calendars live while we search
  const meetingLookup = opts.meetingLookup === false ? undefined : (opts.meetingLookup ?? lookupMeetings);
  const meetingsP = meetingLookup && MEETING_QUESTION.test(question) ? meetingLookup(recentTurns) : undefined;

  const { hits, queries, timings, docs, feeAsk } = await searchAll(convo, { ...opts, corpus });

  // where to apply and who to contact, for the programs this conversation is about
  const cards = opts.programCards === false ? [] : matchPrograms(userTurns, hits).map(cardHit);
  const extras: Hit[] = [];

  // fee questions about a wastewater / NPDES permit: the published formula, worked out when the flow is known
  const currentTexts = (docs?.currentRows ?? []).map((h) => h.chunk.text);
  if (feeAsk) {
    const typedFlow = flowTyped(typed);
    const found = typedFlow ? undefined : findFlowMgd(currentTexts);
    const order = docs?.orders[0]?.id;
    if (typedFlow || found)
      extras.push(
        feeEstimateHit({
          mgd: typedFlow ?? found!.mgd,
          flowSource: typedFlow ? "the flow the visitor gave" : `Order ${order}: "${found!.quote}"`,
          ...surchargesFromText(currentTexts, typed),
        }),
      );
    else extras.push(feeMethodHit());
  }

  // invoices: what the visitor typed, or for a fee question the WDID printed in the permit they named
  const permitWdid = feeAsk && !earlyLookup ? currentTexts.map(findWdid).find(Boolean) : undefined;
  const lateLookup = lookup && permitWdid ? lookup({ wdid: permitWdid }) : undefined;
  const invoiceRows = await (earlyLookup ?? lateLookup);
  if (earlyLookup || lateLookup) timings.invoiceMs = Math.round(performance.now() - i0);
  if (invoiceRows?.length) extras.push(invoiceHit(invoiceRows, typedInvoice ? `invoice ${typedInvoice}` : `WDID ${typedWdid ?? permitWdid}`, today));

  if (commentsP) {
    const items = await commentsP;
    timings.commentsMs = Math.round(performance.now() - c0);
    if (items.length) {
      const ch = commentHits(items, question, today);
      extras.unshift(...ch);
      timings.commentsOpen = openItems(items, today).length;
    }
  }
  if (meetingsP) {
    const r = await meetingsP;
    timings.meetingsMs = Math.round(performance.now() - c0);
    timings.meetingCalendars = r.read.map((c) => c.id);
    // the previous turn supplies the subject when this one has none ("when is the next one?")
    if (r.read.length) extras.unshift(...meetingHits(r, question, today, userTurns.slice(-2, -1).join(" ")));
  }
  // "who do I contact / which office handles this": the Contact Us page's map of tasks to offices
  if (CONTACT_QUESTION.test(question)) extras.push(contactHit(recentTurns));

  const excerpts = [...hits, ...extras, ...cards];

  const contents: { role: "user" | "model"; text: string }[] = convo.slice(0, -1).map((m) => ({
    role: m.role === "user" ? "user" : "model",
    text: m.content,
  }));
  contents.push({
    role: "user",
    text: `EXCERPTS (the only material you may use):\n\n${excerpts.length ? formatExcerpts(corpus, excerpts) : "(none found)"}\n\nVISITOR'S QUESTION: ${question}`,
  });

  opts.onStage?.("writing");
  const g0 = performance.now();
  let onText: ((piece: string) => void) | undefined;
  if (opts.onDelta) {
    const stream = new AnswerStream();
    const onDelta = opts.onDelta;
    onText = (piece) => {
      const add = stream.push(piece);
      if (!add) return;
      timings.firstTextMs ??= Math.round(performance.now() - t0);
      onDelta(add);
    };
  }
  const raw = await model(systemInstruction(today), contents, onText);
  timings.answerMs = Math.round(performance.now() - g0);

  let parsed: { status?: string; answer?: string; citations?: unknown; follow_ups?: unknown; options?: unknown };
  try {
    parsed = JSON.parse(raw.text);
  } catch {
    const m = raw.text.match(/\{[\s\S]*\}/);
    try {
      parsed = m ? JSON.parse(m[0]) : { status: "not_found", answer: handoffText(), citations: [] };
    } catch {
      parsed = { status: "not_found", answer: handoffText(), citations: [] };
    }
  }

  let status: AnswerStatus = STATUSES.includes(parsed.status as AnswerStatus) ? (parsed.status as AnswerStatus) : "not_found";
  let answer = String(parsed.answer ?? "").trim();
  const rawCitations = Array.isArray(parsed.citations) ? parsed.citations.map(String) : [];

  // Map excerpt ids back to sources, keeping only ids that were actually shown to the model.
  const cited: CitedSource[] = [];
  const seen = new Set<string>();
  for (const id of rawCitations) {
    const n = Number(String(id).replace(/[^0-9]/g, ""));
    const hit = excerpts[n - 1];
    if (!hit) continue;
    const s = sourceLink(hit);
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    cited.push(s);
  }

  let guardrail: string | undefined;
  // Cited + Grounded: a factual answer with no valid citation is not shown; the visitor is handed off instead.
  if (status === "answered" && cited.length === 0) {
    guardrail = "answered-without-citation";
    status = "not_found";
    answer = handoffText();
  }
  if (!answer) {
    guardrail = guardrail ?? "empty-answer";
    status = "not_found";
    answer = handoffText();
  }

  const allowed = new Set<string>([CONTACT_PAGE, REGIONAL_MAP]);
  // links the excerpts themselves print (a program card's document links, a notice listed on the live page)
  const printed = excerpts.flatMap((h) => (h.chunk.text.match(/https?:\/\/[^\s)\]>"';,]+/g) ?? []).map((u) => u.replace(/[.,;:]+$/, "")));
  for (const u of [...(corpus?.meta.sources.map((s) => s.url) ?? []), ...excerpts.map((h) => h.chunk.url), ...printed]) {
    allowed.add(u);
    allowed.add(u.replace(/\/$/, ""));
  }
  const stripped = stripUnknownUrls(answer.replace(/\s?\[E\d+(?:\s*,\s*E?\d+)*\]/g, "").trim(), allowed);
  answer = stripped.text;
  if (stripped.removed.length) guardrail = [guardrail, `removed-urls:${stripped.removed.length}`].filter(Boolean).join(",");

  let contactSource: CitedSource | undefined;
  // Knows its limits / hands off: an answer that says it can't find or see something must say who to ask. When
  // the model gave no email or phone, add the matched program's contact line (from its verified card).
  if (status === "not_found" && !/@[\w.-]+\.(?:gov|org|com)|\(?\d{3}\)?[ .-]\d{3}-\d{4}/.test(answer)) {
    const card = cards.find((c) => /Contact:/.test(c.chunk.text));
    const line = card?.chunk.text.match(/Contact:\s*(.+?)\.(?=\s|$)/)?.[1];
    if (card && line) {
      answer = `${answer}\n\nContact: ${line}.`;
      contactSource = sourceLink(card);
      guardrail = [guardrail, "added-contact"].filter(Boolean).join(",");
    }
  }

  const handOff = (status === "not_found" || status === "out_of_scope") && cited.length === 0;
  const sources = [
    ...(contactSource && !cited.some((c) => c.url === contactSource!.url) ? [contactSource] : []),
    ...(handOff ? FIXED_REFERRALS : cited),
  ];
  const options = status === "clarify" ? cleanList(parsed.options, 4, 60) : [];
  const followUps = status === "clarify" || guardrail === "answered-without-citation" ? [] : cleanList(parsed.follow_ups, 3);
  timings.totalMs = Math.round(performance.now() - t0);

  return {
    status,
    answer,
    sources,
    followUps,
    options,
    debug: {
      model: raw.model,
      searchQuery: queries.join(" | "),
      retrieved: excerpts.map((h) => ({ chunkId: h.chunk.id, sourceId: h.chunk.sourceId, title: h.chunk.title, score: h.score })),
      rawCitations,
      guardrail,
      programCards: cards.map((c) => c.chunk.id),
      timings,
    },
  };
}
