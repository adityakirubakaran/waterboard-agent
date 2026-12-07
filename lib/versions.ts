import type { Hit } from "./retrieval";

/**
 * Which version of a yearly or drafted document a passage comes from.
 *
 * In the December 7 interview a drinking water policy researcher said version control is her biggest problem
 * with the site: the Board posts each year's Intended Use Plan as a draft, workshop materials and an adopted
 * version, often on different pages, and it is easy to land on a draft or an old year with nothing saying so.
 * The site shows it: the adopted and draft 2026-27 Drinking Water SRF IUPs are both named 2026-27-dwsrf-iup.pdf
 * in different folders, and the IUP archive page stops at 2024-25.
 *
 * Files of the same document in different years or drafts usually share a name once the year and the draft or
 * final markers are taken out (draft-2026-27-cwsrf-iup.pdf, cwsrf-iup-sfy2025-26-final.pdf -> "cwsrf iup").
 * Passages from such files are labelled (newest, older year, draft), and unless the question names a year,
 * the newest adopted version is put first.
 */

export interface VersionInfo {
  family: string;
  /** first year of the fiscal year, or the year */
  year?: number;
  yearLabel?: string;
  draft: boolean;
}

const FISCAL = [
  /(?:^|[^a-z0-9])s?fy[-_ ]?(20\d{2})[-_ ](?:20)?(\d{2})(?![0-9])/i, // sfy2025-26, fy 2026-2027
  /(?:^|[^a-z0-9])s?fy[-_ ]?(\d{2})[-_ ](\d{2})(?![0-9])/i, // fy25-26
  /(?:^|[^0-9])(20\d{2})[-_ ](?:20)?(\d{2})(?![0-9])/, // 2026-27, 2021_22, 2026-2027
];
const DRAFT = /(?:^|[^a-z])(draft|proposed|tentative|preliminary|drft)(?![a-z])/i;
const MARKERS = /(?:^|[-_ ])(draft|drft|final\d*|proposed|tentative|preliminary|revised|rev|adopted|amended|updated|update|clean|redline|v\d+)(?=$|[-_ ])/gi;
const STRAY = /\b(s?fy|ffy|sfy\d*)\b/gi;

/**
 * Drafts whose file names don't say so, as the program page labels them (checked on the live page 12/7/2026):
 * the DWSRF page lists this file as "Draft 2026-27 Drinking Water State Revolving Fund Intended Use Plan",
 * while the adopted plan has the same file name in another folder.
 */
const DRAFT_URLS = new Set(["https://www.waterboards.ca.gov/drinking_water/services/funding/documents/srf/2026/2026-27-dwsrf-iup.pdf"]);

function fileName(url: string): string {
  const path = decodeURIComponent(url.split(/[?#]/)[0]);
  return (path.split("/").pop() ?? "").replace(/\.[a-z0-9]+$/i, "").toLowerCase();
}

/** Version facts from a file's address and title; undefined when the name carries no year or draft marker. */
export function versionOf(url: string, title = ""): VersionInfo | undefined {
  const name = fileName(url);
  let year: number | undefined;
  let yearLabel: string | undefined;
  let rest = name;
  for (const re of FISCAL) {
    const m = name.match(re);
    if (!m) continue;
    const y1 = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
    const y2 = Number(m[2]);
    if ((y1 + 1) % 100 !== y2 % 100) continue; // 2026-27 is a fiscal year; 2026-0054 is an order number
    year = y1;
    yearLabel = `${y1}-${String(y2 % 100).padStart(2, "0")}`;
    rest = name.replace(m[0], " ");
    break;
  }
  const draft = DRAFT.test(name) || /^\s*draft\b/i.test(title) || DRAFT_URLS.has(url.split(/[?#]/)[0]);
  if (year === undefined && !draft) return undefined;
  const family = rest
    .replace(MARKERS, " ")
    .replace(STRAY, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !/^\d+$/.test(w))
    .join(" ");
  // a family needs a real name left over ("dwsrf iup"), not just "notice" or "report"
  if (family.replace(/\s/g, "").length < 5 || family.split(" ").length < 2) return undefined;
  return { family, year, yearLabel, draft };
}

const askedYear = (question: string): number | undefined => {
  for (const re of FISCAL) {
    const m = question.match(re);
    if (m) {
      const y1 = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
      if ((y1 + 1) % 100 === Number(m[2]) % 100) return y1;
    }
  }
  return undefined;
};

/**
 * Label passages that belong to a document posted in several years or drafts, and put the newest adopted
 * version (or the year the visitor named) before the others. Returns the hits and how many were labelled.
 */
export function labelVersions(hits: Hit[], question: string): { hits: Hit[]; labelled: number } {
  const info = hits.map((h) => versionOf(h.chunk.url, h.chunk.title));
  const families = new Map<string, number[]>();
  info.forEach((v, i) => {
    if (v) families.set(v.family, [...(families.get(v.family) ?? []), i]);
  });
  const wanted = askedYear(question);
  const label = new Map<number, string>();
  const rank = new Map<number, number>(); // lower = earlier within its family
  for (const idx of families.values()) {
    const vs = idx.map((i) => info[i]!);
    const urls = new Set(idx.map((i) => hits[i].chunk.url.split("#")[0]));
    const years = vs.map((v) => v.year).filter((y): y is number => y !== undefined);
    const newest = years.length ? Math.max(...years) : undefined;
    const newestAdopted = Math.max(-1, ...vs.filter((v) => !v.draft && v.year !== undefined).map((v) => v.year!));
    for (const i of idx) {
      const v = info[i]!;
      const parts: string[] = [];
      const fy = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
      if (v.draft) {
        const tag = `DRAFT${v.yearLabel ? ` (${v.yearLabel})` : ""}`;
        parts.push(
          newestAdopted >= 0 && newestAdopted >= (v.year ?? 0)
            ? `${tag}: the adopted ${fy(newestAdopted)} version is also in these excerpts; use the adopted one`
            : `${tag}: say it is the draft; the adopted version may be posted on the program page`,
        );
      }
      if (urls.size > 1 && v.year !== undefined && newest !== undefined) {
        if (v.year < newest) parts.push(`OLDER YEAR (${v.yearLabel}): the newest version in these excerpts is ${fy(newest)}`);
        else if (!v.draft) parts.push(`NEWEST VERSION in these excerpts (${v.yearLabel})`);
      }
      if (parts.length) label.set(i, parts.join("; "));
      // order: the year asked for, else newest adopted, then newest draft, then older years
      const y = v.year ?? newest ?? 0;
      rank.set(i, wanted !== undefined ? (v.year === wanted ? (v.draft ? 1 : 0) : 2 + (newest ?? y) - y) : (newest ?? y) - y + (v.draft ? 0.5 : 0));
    }
  }
  if (!label.size) return { hits, labelled: 0 };
  const labelled = hits.map((h, i) => (label.has(i) ? { ...h, chunk: { ...h.chunk, version: label.get(i) } } : h));
  // reorder within each family only: its members keep the positions the family already had
  const out = [...labelled];
  for (const idx of families.values()) {
    if (idx.length < 2) continue;
    const sorted = [...idx].sort((a, b) => (rank.get(a)! - rank.get(b)!) || a - b);
    idx.forEach((slot, k) => (out[slot] = labelled[sorted[k]]));
  }
  return { hits: out, labelled: label.size };
}
