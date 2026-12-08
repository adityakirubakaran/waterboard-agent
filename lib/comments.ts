import type { Hit } from "./retrieval";

/**
 * Open public comment periods, read live from the State Water Board's "Documents for Public Comment" page.
 *
 * In the December 7 interview a drinking water policy researcher said comment periods are one of the main ways
 * people engage with the Board, but the notices are scattered across the site, so it is hard to tell what is
 * open right now. That page lists every State Water Board comment period in tables by year: the topic, its
 * notice and program page, and the deadline ("01/15/2027 by noon"). The index only holds an old copy of it
 * (on 12/7/2026 the live agent said nothing was open while the Utility Wildfire General Order was open until
 * 01/15/2027), so the page is read live and filtered by today's date.
 */
export const COMMENTS_URL = "https://www.waterboards.ca.gov/public_notices/comments/";
export const COMMENTS_NAME = "Documents for Public Comment";
export const BOARD_CALENDAR_URL = "https://www.waterboards.ca.gov/board_info/calendar/";
const SITE = "https://www.waterboards.ca.gov";

/** A question about comment periods, public input or workshops. */
export const COMMENT_QUESTION =
  /\bcomment(?:s|ing)?\s+(?:period|deadline|opportunit|letter)\w*|\bopen (?:for|to) (?:public )?comment|\bpublic (?:comment|input|review)\b|\b(?:submit|send|write|make) (?:a |my |public )?(?:written )?comment|\bcomment on\b|\bworkshops?\b|\bweigh in\b|\bpublic hearing/i;

export interface CommentItem {
  topic: string;
  text: string;
  /** "01/15/2027 by noon" as printed */
  deadline: string;
  /** yyyy-mm-dd */
  due: string;
  links: { label: string; url: string }[];
  emails: string[];
}

const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
export const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
export const strip = (html: string) => decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;

/** Every row of the page's tables that has a deadline date. */
export function parseComments(html: string): CommentItem[] {
  const out: CommentItem[] = [];
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const cells = [...row.split(/<\/tr>/i)[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (cells.length < 2) continue;
    const dateCell = cells.slice(1).find((c) => DATE.test(strip(c)));
    if (!dateCell) continue;
    const deadline = strip(dateCell).replace(/\s+/g, " ");
    const [, m, d, y] = deadline.match(DATE)!;
    const first = cells[0];
    const topic = strip(first.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1] ?? first.split(/<br/i)[0]);
    const text = strip(first).replace(topic, "").trim();
    const links: CommentItem["links"] = [];
    const emails = new Set<string>();
    for (const c of cells) {
      for (const a of c.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
        const href = decode(a[1]).trim();
        const label = strip(a[2]);
        if (/^mailto:/i.test(href)) emails.add(href.slice(7));
        else if (label) links.push({ label, url: href.startsWith("http") ? href : SITE + (href.startsWith("/") ? href : `/public_notices/comments/${href}`) });
      }
    }
    for (const e of text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) emails.add(e.replace(/\.$/, ""));
    out.push({ topic, text, deadline: deadline.slice(0, 40), due: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, links, emails: [...emails] });
  }
  return out;
}

const MONTHS = "january february march april may june july august september october november december".split(" ");

/**
 * yyyy-mm-dd for a date the agent prints. The server's `today` is the long form ("Monday, December 7, 2026"),
 * and deadlines are compared as yyyy-mm-dd, so a long date compared as text put every deadline in the past
 * (live on 12/7/2026 the agent said nothing was open while one period ran to 01/15/2027).
 */
export function isoDay(today: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(today)) return today;
  const m = today.match(/\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
  if (m && month) return `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const us = today.match(DATE);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  throw new Error(`Unrecognized date: ${today}`);
}

/** Open on `today`: the deadline has not passed. Soonest deadline first. */
export const openItems = (items: CommentItem[], today: string) => {
  const day = isoDay(today);
  return items.filter((i) => i.due >= day).sort((a, b) => a.due.localeCompare(b.due));
};

const STOP = new Set(
  (
    "the a an and or of for to on in at is are was any there right now open public comment comments period periods deadline state water " +
    "board boards can i my we our what which when where how about does do still this that with from will written accept " +
    "plan plans draft final proposed revised policy policies order orders general report program programs notice regulation regulations " +
    "amendment amendments update updates review guidelines document documents"
  ).split(" "),
);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));

/** Closed items from the last two years whose topic shares a word with the question (newest first). */
export function relatedItems(items: CommentItem[], question: string, todayIn: string, max = 3): CommentItem[] {
  const q = new Set(words(question));
  if (!q.size) return [];
  const today = isoDay(todayIn);
  const since = `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`;
  return items
    .filter((i) => i.due < today && i.due >= since && words(`${i.topic} ${i.text}`).some((w) => q.has(w)))
    .sort((a, b) => b.due.localeCompare(a.due))
    .slice(0, max);
}

const linkList = (i: CommentItem) => i.links.map((l) => `${l.label}: ${l.url}`).join("; ");

/**
 * Excerpts for the answer: one listing what is open (or that nothing is), read live, plus one per open item
 * linked to its notice, so the answer can point to each notice directly.
 */
export function commentHits(items: CommentItem[], question: string, todayIn: string): Hit[] {
  const today = isoDay(todayIn);
  const open = openItems(items, today);
  const related = relatedItems(items, question, today);
  const lines = [
    `OPEN COMMENT PERIODS (read live from the State Water Board's ${COMMENTS_NAME} page on ${today}; comments are addressed to the Clerk to the Board unless the item names another address):`,
    ...(open.length
      ? open.map((i, n) => `${n + 1}. ${i.topic}: comments due ${i.deadline}. ${i.text}${i.emails.length ? ` Send to: ${i.emails.join(", ")}.` : ""}`)
      : [`None: every comment deadline on the page has passed as of ${today}.`]),
    ...(related.length ? ["Recently closed periods on the same subject:", ...related.map((i) => `- ${i.topic}: closed ${i.deadline}.`)] : []),
    "This page covers the State Water Board only. Each regional water board posts its own comment periods on its own site, and workshops and hearings are on the Board Meeting Calendar.",
  ];
  const list: Hit = {
    score: 0,
    chunk: {
      id: "comment-periods",
      sourceId: "comment-periods",
      url: COMMENTS_URL,
      title: `${COMMENTS_NAME} (read live)`,
      section: "Public comment",
      format: "html",
      heading: `Comment periods open on ${today}`,
      text: lines.join("\n"),
      date: today,
    },
  };
  const perItem: Hit[] = [...open, ...related].slice(0, 5).flatMap((i, n) => {
    const notice = i.links.find((l) => /notice/i.test(l.label) && !/aviso/i.test(l.label)) ?? i.links[0];
    if (!notice) return [];
    return [
      {
        score: 0,
        chunk: {
          id: `comment-item-${n + 1}`,
          sourceId: `comment-item-${n + 1}`,
          url: notice.url,
          title: `${i.topic} (${notice.label.toLowerCase()})`,
          section: "Public comment",
          format: /\.pdf$/i.test(notice.url) ? ("pdf" as const) : ("html" as const),
          heading: i.due >= today ? `Open for comment until ${i.deadline}` : `Comment period closed ${i.deadline}`,
          text: `${i.topic}. ${i.text} Deadline to receive comments: ${i.deadline}. Files: ${linkList(i)}.`,
          date: today,
        },
      },
    ];
  });
  return [list, ...perItem];
}

let cache: { at: number; items: CommentItem[] } | undefined;

/** Read the page (cached for 30 minutes per server instance). */
export async function lookupComments(opts: { fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<CommentItem[]> {
  if (cache && Date.now() - cache.at < 30 * 60_000) return cache.items;
  const f = opts.fetch ?? fetch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 6000);
  try {
    const res = await f(COMMENTS_URL, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (Water Boards Assistant student prototype)" } });
    if (!res.ok) return [];
    const items = parseComments(await res.text());
    if (items.length) cache = { at: Date.now(), items };
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** For tests. */
export function clearCommentCache() {
  cache = undefined;
}
