/**
 * Add files from a copy of the Water Boards' web server to the full-site Upstash index.
 *
 * The Water Boards sent a copy of the 5,000 most-used files on waterboards.ca.gov (over 96% of site traffic).
 * About 500 of its documents were not in the index: the crawl stopped at its passage limit before reaching
 * them, could not download them, or never found them, and it never read Word or Excel files at all. This
 * reads them from disk (PDF, Word .docx, Excel .xlsx/.xlsm, saved pages) and stores their passages exactly
 * like the crawler does: same passage size, same ids, and the file's real waterboards.ca.gov address, so
 * answers cite and link the live file. Files the crawl already stored are skipped.
 *
 *   npm run add-files -- --dry-run                 read everything, count passages, write nothing
 *   npm run add-files                              add them (needs UPSTASH_VECTOR_REST_URL and _TOKEN)
 *   npm run add-files -- --dir path/to/files       another folder (default data/server-files)
 *   npm run add-files -- --all                     also re-add files the crawl already stored
 *   npm run add-files -- --limit 20                only the first 20 files (a quick check)
 *   npm run add-files -- --kind sheet --all        re-add every spreadsheet (after a change to how they are read)
 *
 * Spreadsheets posted every month under a dated name (order-dw-2025-0002-ddw-sources-20260611-update.xlsx)
 * keep only the newest copy; older copies are left out, and removed from the index if an earlier run added
 * them. Word and Excel files the crawler stored as unreadable text are re-added from the file. At the end,
 * data/orders.json (which files hold each order) is rebuilt.
 *
 * The folder mirrors the site: data/server-files/drinking_water/certlic/... is
 * https://www.waterboards.ca.gov/drinking_water/certlic/...
 */
import fs from "node:fs";
import path from "node:path";
import "../lib/env";
import { readCrawlState, summarize, writeCrawlState, type CrawlState } from "../lib/crawlState";
import { readDataStoreConfig } from "../lib/dataStoreConfig";
import { urlKey, type Passage } from "../lib/extract";
import { Fetcher } from "../lib/fetchDoc";
import { docxToDoc, fileKind, htmlFileToDoc, pdfPagesToDoc, sheetToDoc, type FileDoc } from "../lib/fileText";
import { docId, toVectorData, vectorConfigured, vectorIndex, type VectorMeta } from "../lib/vectorStore";
import { datedFamily } from "../lib/tables";
import { writeOrderIndex } from "./order-index";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};

const DIR = path.resolve(opt("--dir") ?? path.join("data", "server-files"));
const DRY = flag("--dry-run");
const ALL = flag("--all");
const LIMIT = Number(opt("--limit") ?? Infinity);
const STATE_DIR = opt("--state-dir");
const KIND = opt("--kind");
const SITE = "https://www.waterboards.ca.gov/";
const UPSERT_BATCH = 32;
const MAX_PENDING = 20_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const cfg = readDataStoreConfig().fullSite;
/**
 * Most-used lists (the 2026 impaired waters list has about 1,600 passages) would lose most of their rows at
 * the crawler's 150 passages per document, so spreadsheets keep up to 1,000.
 */
const MAX_SHEET_PASSAGES = 1000;

/** Every file under dir, as paths relative to it (dot folders and dot files left out). */
export function walk(dir: string, rel = ""): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(dir, r));
    else if (e.isFile()) out.push(r);
  }
  return out.sort();
}

/** data/server-files/a b/c.pdf -> https://www.waterboards.ca.gov/a%20b/c.pdf */
export function siteUrl(rel: string): string {
  return SITE + rel.split(/[\\/]/).map(encodeURIComponent).join("/");
}

/**
 * Older monthly copies of a spreadsheet: for files whose names differ only by a date, every one but the newest.
 */
export function olderCopies(rels: string[]): Set<string> {
  const newest = new Map<string, string>();
  const fams = new Map<string, { key: string; date: string }>();
  for (const rel of rels) {
    if (fileKind(rel) !== "sheet") continue;
    const f = datedFamily(rel);
    if (!f) continue;
    fams.set(rel, f);
    if (f.date > (newest.get(f.key) ?? "")) newest.set(f.key, f.date);
  }
  return new Set([...fams].filter(([, f]) => newest.get(f.key) !== f.date).map(([rel]) => rel));
}

/** The crawler fetched some Word and Excel files as if they were pages and stored unreadable text. */
export function crawlerCouldNotRead(kind: string | undefined, entry: { title?: string; url: string } | undefined): boolean {
  return (kind === "doc" || kind === "sheet") && Boolean(entry) && (!entry!.title || entry!.title === entry!.url || /^https?:\/\//.test(entry!.title));
}

/** Ids of a file's passages from..to (1-based, inclusive). */
const passageIds = (sid: string, from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => `${sid}-${from + i}`);

async function read(file: string, rel: string, fetcher: Fetcher, boiler?: Set<string>): Promise<FileDoc> {
  const buf = fs.readFileSync(file);
  switch (fileKind(rel)) {
    case "pdf":
      return pdfPagesToDoc((await fetcher.pdfToPages(buf)).pages, rel);
    case "doc":
      return docxToDoc(buf, rel);
    case "sheet":
      return sheetToDoc(buf, rel);
    case "html":
      return htmlFileToDoc(buf.toString("utf8"), rel, boiler);
    default:
      throw new Error("not a PDF, Word, Excel or page file");
  }
}

async function main() {
  if (!fs.existsSync(DIR)) {
    console.error(`[add-files] no folder at ${DIR}`);
    process.exit(1);
  }
  if (!DRY && !vectorConfigured()) {
    console.error("[add-files] set UPSTASH_VECTOR_REST_URL and UPSTASH_VECTOR_REST_TOKEN in .env.local (or use --dry-run)");
    process.exit(1);
  }
  const index = DRY ? null : vectorIndex();
  if (index) {
    const info = await index.info();
    console.log(`[add-files] Upstash index OK: ${info.vectorCount.toLocaleString()} passages stored (${info.pendingVectorCount} still being indexed)`);
    await index.upsert([{ id: "__add_files_check__", data: "write check", metadata: { url: "", title: "", format: "html", sourceId: "check" } }]);
    await index.delete(["__add_files_check__"]);
  }

  const state: CrawlState | null = readCrawlState(STATE_DIR);
  const boiler = state?.boilerplate ? new Set(state.boilerplate) : undefined;
  const fetcher = new Fetcher({
    gapMs: 0,
    maxPdfBytes: Number.MAX_SAFE_INTEGER, // already on disk; the download limit doesn't apply
    maxPdfPages: cfg.maxPdfPages,
    maxRefusalsInARow: 1,
    onBlocked: "stop",
  });

  const files = walk(DIR);
  const older = olderCopies(files);
  const counts = { files: files.length, read: 0, already: 0, unsupported: 0, empty: 0, failed: 0, passages: 0, olderCopies: 0, removed: 0 };
  const byKind: Record<string, { files: number; passages: number }> = {};
  let pending: { id: string; data: string; metadata: VectorMeta }[] = [];

  const flush = async () => {
    if (!index || !pending.length) return;
    const batch = pending;
    pending = [];
    for (let i = 0; i < batch.length; i += UPSERT_BATCH) {
      for (let attempt = 0; ; attempt++) {
        try {
          const info = attempt === 0 && i % (UPSERT_BATCH * 50) === 0 ? await index.info() : undefined;
          if (info && info.pendingVectorCount > MAX_PENDING) {
            console.log(`[add-files] Upstash is still indexing ${info.pendingVectorCount.toLocaleString()} passages; pausing 20 s`);
            await sleep(20_000);
          }
          await index.upsert(batch.slice(i, i + UPSERT_BATCH));
          break;
        } catch (e) {
          if (attempt >= 6) throw e;
          const wait = Math.min(120_000, 5_000 * 2 ** attempt);
          console.warn(`[add-files] Upstash busy (${String(e).slice(0, 120)}); waiting ${Math.round(wait / 1000)} s`);
          await sleep(wait);
        }
      }
    }
  };

  let n = 0;
  for (const rel of files) {
    if (n >= LIMIT) break;
    const kind = fileKind(rel);
    if (!kind) {
      counts.unsupported++;
      continue;
    }
    if (KIND && kind !== KIND) continue;
    const url = siteUrl(rel);
    const key = urlKey(url);
    const entry = state?.docs[key];
    if (older.has(rel)) {
      // an older monthly copy: leave it out, and take it out of the index if an earlier run added it
      counts.olderCopies++;
      if (entry?.status === "ok" && entry.chunks) {
        counts.removed += entry.chunks;
        if (index) await index.delete(passageIds(docId(key), 1, entry.chunks));
        if (state && !DRY) {
          state.docs[key] = { ...entry, status: "skipped", chunks: 0, error: "older copy of a monthly spreadsheet", at: new Date().toISOString() };
          state.passages -= entry.chunks;
        }
      }
      continue;
    }
    if (!ALL && entry?.status === "ok" && !crawlerCouldNotRead(kind, entry)) {
      counts.already++;
      continue;
    }
    n++;
    let doc: FileDoc;
    try {
      doc = await read(path.join(DIR, rel), rel, fetcher, boiler);
    } catch (e) {
      counts.failed++;
      console.warn(`[add-files] could not read ${rel}: ${String((e as Error)?.message ?? e).slice(0, 120)}`);
      continue;
    }
    const cap = kind === "sheet" ? MAX_SHEET_PASSAGES : cfg.maxPassagesPerDoc;
    const passages: Passage[] = doc.passages.filter((p) => p.text.replace(/\W/g, "").length > 20).slice(0, cap);
    counts.read++;
    if (!passages.length) {
      counts.empty++;
      console.log(`[add-files] no text in ${rel}${kind === "pdf" ? " (scanned PDF without a text layer)" : ""}`);
      continue;
    }
    const sid = docId(key);
    const format = kind === "pdf" ? "pdf" : "html";
    for (const [i, p] of passages.entries()) {
      pending.push({
        id: `${sid}-${i + 1}`,
        data: toVectorData({ title: doc.title, heading: p.heading, text: p.text }),
        metadata: { url, title: doc.title, heading: p.heading, page: p.page, format, date: doc.date, sourceId: sid },
      });
    }
    counts.passages += passages.length;
    byKind[kind] = { files: (byKind[kind]?.files ?? 0) + 1, passages: (byKind[kind]?.passages ?? 0) + passages.length };
    // a re-added file with fewer passages than before: remove the ones past its new end
    const before = entry?.status === "ok" ? entry.chunks ?? 0 : 0;
    if (index && before > passages.length) {
      await flush();
      await index.delete(passageIds(sid, passages.length + 1, before));
      counts.removed += before - passages.length;
    }
    if (state && !DRY) {
      const prev = state.docs[key]?.status === "ok" ? state.docs[key].chunks : 0;
      state.docs[key] = { url, status: "ok", chunks: passages.length, title: doc.title, date: doc.date, format, at: new Date().toISOString() };
      state.passages += passages.length - prev;
    }
    if (pending.length >= UPSERT_BATCH * 8) await flush();
    if (counts.read % 25 === 0) console.log(`[add-files] ${counts.read} files read, ${counts.passages.toLocaleString()} passages`);
  }
  await flush();
  if (state && !DRY) {
    writeCrawlState(state, summarize(state, false, "added server files"), STATE_DIR);
    if (!STATE_DIR) {
      const n = writeOrderIndex();
      if (n) console.log(`[add-files] data/orders.json lists the files of ${n.toLocaleString()} orders`);
    }
  }

  console.log(
    `[add-files] ${DRY ? "dry run: " : ""}${counts.read} files read (${counts.already} already in the index, ${counts.unsupported} other file types, ${counts.empty} without text, ${counts.failed} could not be read, ${counts.olderCopies} older monthly copies left out)`,
  );
  if (counts.removed) console.log(`[add-files] ${DRY ? "would remove" : "removed"} ${counts.removed.toLocaleString()} passages (older monthly copies, and the old end of re-added files)`);
  for (const [k, v] of Object.entries(byKind)) console.log(`  ${k}: ${v.files} files, ${v.passages.toLocaleString()} passages`);
  console.log(`[add-files] ${DRY ? "would add" : "added"} ${counts.passages.toLocaleString()} passages`);
  if (index) {
    const info = await index.info();
    console.log(`[add-files] index now holds ${info.vectorCount.toLocaleString()} passages (${info.pendingVectorCount} still being indexed)`);
  }
}

if (process.argv[1] && /add-files/.test(process.argv[1]))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
