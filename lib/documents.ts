/**
 * Permit and order numbers in a conversation, and how to find that exact document in the full-site index.
 *
 * In the November 30 interview a city wastewater manager asked about "R3-2024-0001" and the dense search
 * returned the 2014 order and enforcement orders that mention it, so the assistant said the permit itself was
 * not available. A number like that names one file, so the assistant now also searches inside the files whose
 * address carries the number, and for "what changed" questions inside the order it replaced.
 */

export interface OrderRef {
  /** As the Water Boards write it: R3-2024-0001, WQ 2013-0001-DWQ. */
  id: string;
  region?: string; // "1".."9" for regional board orders
  year: string;
  num: string;
  suffix?: string; // DWQ, DDW... for State Water Board orders
}

const REGION_DIRS: Record<string, string> = {
  "1": "northcoast",
  "2": "sanfranciscobay",
  "3": "centralcoast",
  "4": "losangeles",
  "5": "centralvalley",
  "6": "lahontan",
  "7": "coloradoriver",
  "8": "santaana",
  "9": "sandiego",
};

export const REGION_NAMES: Record<string, string> = {
  "1": "North Coast",
  "2": "San Francisco Bay",
  "3": "Central Coast",
  "4": "Los Angeles",
  "5": "Central Valley",
  "6": "Lahontan",
  "7": "Colorado River Basin",
  "8": "Santa Ana",
  "9": "San Diego",
};

// "R3-2024-0001", "R3 2024 0001", and the spaced form PDFs produce: "R3 - 2014 - 0033"
const REGIONAL = /\bR\s?([1-9])\s?[-–]?\s?(\d{4})\s?[-–]?\s?(\d{3,4})\b/gi;
// "WQ 2013-0001-DWQ", "Order 2022-0103-DWQ"
const STATEWIDE = /\b(?:WQO?\s?)?((?:19|20)\d{2})\s?[-–]\s?(\d{4})\s?[-–]\s?(DWQ|DDW|EXEC|DWR|UST)\b/gi;

/** Order numbers in a text, in the order they appear, without repeats. */
export function findOrders(text: string): OrderRef[] {
  const out: OrderRef[] = [];
  const seen = new Set<string>();
  const add = (o: OrderRef) => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    out.push(o);
  };
  const found: { at: number; ref: OrderRef }[] = [];
  for (const m of text.matchAll(REGIONAL)) {
    const [, region, year, n] = m;
    if (Number(year) < 1950 || Number(year) > 2100) continue;
    const num = n.padStart(4, "0");
    found.push({ at: m.index ?? 0, ref: { id: `R${region}-${year}-${num}`, region, year, num } });
  }
  for (const m of text.matchAll(STATEWIDE)) {
    const [, year, num, suffix] = m;
    found.push({ at: m.index ?? 0, ref: { id: `WQ ${year}-${num}-${suffix.toUpperCase()}`, year, num, suffix: suffix.toUpperCase() } });
  }
  for (const f of found.sort((a, b) => a.at - b.at)) add(f.ref);
  return out;
}

/**
 * Orders the conversation is about: the visitor's own turns first (latest first), then numbers the assistant
 * named in its answers (for example the order a permit replaced).
 */
export function conversationOrders(messages: { role: string; content: string }[], max = 2): OrderRef[] {
  const out: OrderRef[] = [];
  const push = (list: OrderRef[]) => {
    for (const o of list) if (out.length < max && !out.some((x) => x.id === o.id)) out.push(o);
  };
  const users = messages.filter((m) => m.role === "user").map((m) => m.content);
  for (const u of [...users].reverse()) push(findOrders(u));
  const bots = messages.filter((m) => m.role !== "user").map((m) => m.content);
  for (const b of [...bots].reverse()) push(findOrders(b));
  return out;
}

const glob = (s: string) => `url GLOB '*${s.replace(/['*?[\]]/g, "")}*'`;

/**
 * Upstash filter for the files whose address carries the order number. Regional files are named many ways
 * (r3-2024-0001.pdf, 2014_0033_order_tso.pdf, 2026-0054-slo-aclo.pdf), so the year and number are matched in
 * each spelling, inside that regional board's folder.
 */
export function orderFilter(o: OrderRef): string {
  if (o.region) {
    const r = o.region;
    const forms = [`r${r}-${o.year}-${o.num}`, `R${r}-${o.year}-${o.num}`, `${o.year}-${o.num}`, `${o.year}_${o.num}`];
    const dir = REGION_DIRS[r];
    return `url GLOB '*/${dir}/*' AND (${forms.map(glob).join(" OR ")})`;
  }
  const s = o.suffix ?? "DWQ";
  const forms = [`${o.year}-${o.num}-${s.toLowerCase()}`, `${o.year}-${o.num}-${s}`, `wqo${o.year}-${o.num}`, `wqo${o.year}_${o.num}`, `wqo_${o.year}_${o.num}`];
  return forms.map(glob).join(" OR ");
}

/** True when an address is one of the files for this order. */
export function urlIsOrder(url: string, o: OrderRef): boolean {
  const u = url.toLowerCase();
  if (o.region) {
    if (!u.includes(`/${REGION_DIRS[o.region]}/`)) return false;
    return u.includes(`${o.year}-${o.num}`) || u.includes(`${o.year}_${o.num}`);
  }
  return u.includes(`${o.year}-${o.num}`) || u.includes(`${o.year}_${o.num}`);
}

/** "What changed between this permit and the last one?" and similar. */
export const COMPARE_QUESTION =
  /\b(?:what(?:'s| has| have| is)? (?:changed|different|new)|chang(?:e|es|ed) (?:between|from|since)|differen(?:ce|ces|t) (?:between|from)|compare[sd]?|comparison|versus|vs\.?|previous (?:permit|order)|last (?:permit|order)|prior (?:permit|order)|old(?:er)? (?:permit|order)|earlier (?:permit|order)|the one (?:it|this) replaced)\b/i;

/** Searches inside the current order that find its fact sheet's account of the order it replaced. */
export const CHANGE_QUERIES = [
  "changes from the previous Order",
  "effluent limitation not retained from the previous Order",
  "the previous Order did not include; new effluent limitation in this Order",
  "monitoring requirements changed from the previous Order",
  "this Order supersedes Order",
];

/** The order this one replaced, from its own words ("this Order supersedes Order R3 - 2014 - 0033"). */
export function supersededOrder(texts: string[], current: OrderRef): OrderRef | undefined {
  for (const t of texts) {
    const m = t.match(/supersed\w*\s+(?:Waste Discharge Requirements\s+)?Order(?:\s+No\.?)?\s+((?:R\s?[1-9]\s?[-–]?\s?\d{4}\s?[-–]?\s?\d{3,4})|(?:(?:WQO?\s?)?\d{4}\s?[-–]\s?\d{4}\s?[-–]\s?[A-Z]{3,4}))/i);
    if (!m) continue;
    const o = findOrders(m[1])[0];
    if (o && o.id !== current.id) return o;
  }
  return undefined;
}

/** A Waste Discharge Identification number as permits print it: "WDID 3 400107001". */
export function findWdid(text: string): string | undefined {
  const m = text.match(/\bWDID(?:\s*(?:No\.?|Number|#))?\s*:?\s*([1-9][A-Z]?)\s?(\d{2}[A-Z0-9]\d{6})\b/i);
  return m ? `${m[1].toUpperCase()} ${m[2].toUpperCase()}` : undefined;
}

/** WDIDs the visitor typed, with or without the word "WDID" ("3 400107001"). */
export function findWdidsTyped(text: string): string[] {
  const out = new Set<string>();
  const tagged = findWdid(text);
  if (tagged) out.add(tagged);
  for (const m of text.matchAll(/\b([1-9](?:[SFRAB])?)\s(\d{2}[A-Z0-9]\d{6})\b/g)) out.add(`${m[1]} ${m[2]}`);
  return [...out];
}

/** Annual fee invoice numbers as printed (WD-0213791 or WD0213791), without the dash the search wants left out. */
export function findInvoiceNumbers(text: string): string[] {
  const out = new Set<string>();
  // NPDES numbers (CA0049224) have the same shape and are not invoices
  for (const m of text.matchAll(/\b(?!CA)([A-Z]{2})-?(\d{7})\b/g)) out.add(`${m[1]}${m[2]}`);
  return [...out];
}

/** The permitted (or design) flow a permit states, in million gallons per day. */
export function findFlowMgd(texts: string[]): { mgd: number; quote: string } | undefined {
  const patterns = [
    /permitted flow\s*\(?\s*(\d+(?:\s?\.\s?\d+)?)\s*MGD/i,
    /permitted (?:effluent )?flow(?: of| is)?\s*(\d+(?:\s?\.\s?\d+)?)\s*(?:MGD|million gallons per day)/i,
    /design (?:flow )?capacity of (?:the )?(?:Facility|plant|treatment plant) is\s*(\d+(?:\s?\.\s?\d+)?)\s*MGD/i,
    /(?:average dry weather|design) flow (?:of|is)\s*(\d+(?:\s?\.\s?\d+)?)\s*(?:MGD|million gallons per day)/i,
  ];
  for (const re of patterns)
    for (const t of texts) {
      const m = t.match(re);
      if (!m) continue;
      const mgd = Number(m[1].replace(/\s/g, ""));
      if (mgd > 0 && mgd < 2000) return { mgd, quote: m[0].replace(/\s+/g, " ") };
    }
  return undefined;
}

/** A flow the visitor typed ("our plant is permitted for 5.4 MGD"). */
export function flowTyped(text: string): number | undefined {
  const m = text.match(/\b(\d+(?:\.\d+)?)\s*(?:mgd|million gallons (?:per|a) day)\b/i);
  const n = m ? Number(m[1]) : NaN;
  return n > 0 && n < 2000 ? n : undefined;
}
