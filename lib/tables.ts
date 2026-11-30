import type { Hit } from "./retrieval";

/**
 * Spreadsheet rows in search results.
 *
 * The Water Boards' server copy added about 100 spreadsheets to the index (the 303(d) list, the well testing
 * program directory, operator lists, the PFAS order's monthly source lists). Each passage is a few rows
 * ("County: FRESNO; Regulating Agency: DISTRICT 23; Water System Name: ..."), and rows like that are a close
 * match for any question that names a county or a water system: on 11/30/2026, 11 of the 14 passages for
 * "I need a certified lab for well water testing in Fresno County" were PFAS source lists. Rows are useful
 * only when the visitor is asking about that table, so a table's rows stay in the results when a word of
 * its file, folder or sheet names is in the question ("303(d) list", "well testing", "operator"), and only
 * from the newest of its monthly copies. The rest move to the end of the list, behind every other passage.
 */

const TABLE_FILE = /\.(?:xlsx|xlsm|xls|csv)(?:$|[?#])/i;

/** Words too common in questions, or in file names, to say what a table is about. */
const GENERIC = new Set(
  (
    "sheet sheets table tables data list lists key keys definitions definition readme read instructions notes summary update updated " +
    "final draft revised appendix apx app docs doc documents report reports form forms template templates version rev copy public " +
    "the and for with all new from this that water waters california state board boards program programs county counties order orders " +
    "info information general tab tabs landing index sortable monthly posting active"
  ).split(" "),
);

/** Short names in file names, spelled out so they can match a visitor's words. */
const ABBREVIATIONS: Record<string, string> = {
  oper: "operator operators",
  dist: "distribution",
  treat: "treatment",
  ust: "underground storage tank",
  esl: "environmental screening levels",
  uwuo: "urban water use objective",
  lsli: "lead service line inventory",
  lcrr: "lead copper rule",
  caa: "cleanup abatement account",
  sep: "supplemental environmental project projects",
  ir: "integrated report",
  wq: "water quality",
  gw: "groundwater",
};

const words = (s: string): string[] =>
  s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/(\d+)\s*\(\s*([a-z])\s*\)/g, "$1$2") // 303(d) -> 303d
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** What a spreadsheet is about, from its file name, its folder and its sheet names. */
export function tableWords(url: string, title = ""): string[] {
  const parts = decodeURIComponent(url.split(/[?#]/)[0]).split("/");
  const name = (parts.pop() ?? "").replace(/\.[a-z0-9]+$/i, "");
  const folders = parts.slice(-2).join(" "); // ".../pfas_ddw_general_order/docs/"
  const sheets = title.match(/\(spreadsheet: ([^)]*)/)?.[1] ?? "";
  const out = new Set<string>();
  for (const w of words(`${name} ${folders.replace(/_/g, " ")} ${sheets}`)) {
    for (const x of (ABBREVIATIONS[w] ?? w).split(" ")) if (x.length >= 3 && !/^\d+$/.test(x) && !GENERIC.has(x)) out.add(x);
  }
  return [...out];
}

/** The same word, or a short ending away ("well"/"wells", "test"/"testing", "operator"/"operators"). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 4 && l.startsWith(s) && l.length - s.length <= 3;
}

export function isTable(h: Hit): boolean {
  return TABLE_FILE.test(h.chunk.url);
}

/** True when the question is about this table. */
export function questionAboutTable(question: string, h: Hit): boolean {
  const q = words(question).filter((w) => w.length >= 3);
  return tableWords(h.chunk.url, h.chunk.title).some((t) => q.some((w) => sameWord(t, w)));
}

const DATE_IN_NAME = /(?:19|20)\d{2}(?:[-_]?)(?:0[1-9]|1[0-2])(?:[-_]?)(?:0[1-9]|[12]\d|3[01])/;

/** The same file apart from its date ("...-sources-20260611-update.xlsx"), and that date. */
export function datedFamily(url: string): { key: string; date: string } | undefined {
  const file = url.split(/[?#]/)[0];
  const m = file.split("/").pop()?.match(DATE_IN_NAME);
  if (!m) return undefined;
  return { key: file.replace(m[0], "*"), date: m[0].replace(/\D/g, "") };
}

/** Keep table rows the question is about, from the newest copy of each table; move the rest to the end. */
export function tableRowsOnTopic(hits: Hit[], question: string): { hits: Hit[]; dropped: number } {
  if (!hits.some(isTable)) return { hits, dropped: 0 };
  const newest = new Map<string, string>();
  for (const h of hits) {
    if (!isTable(h)) continue;
    const f = datedFamily(h.chunk.url);
    if (f && f.date > (newest.get(f.key) ?? "")) newest.set(f.key, f.date);
  }
  const keep: Hit[] = [];
  const moved: Hit[] = [];
  for (const h of hits) {
    if (!isTable(h)) {
      keep.push(h);
      continue;
    }
    const f = datedFamily(h.chunk.url);
    const old = f !== undefined && newest.get(f.key) !== f.date;
    (old || !questionAboutTable(question, h) ? moved : keep).push(h);
  }
  return { hits: [...keep, ...moved], dropped: moved.length };
}
