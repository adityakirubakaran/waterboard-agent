import { BOARD_CALENDAR_URL, isoDay, strip } from "./comments";
import type { Hit } from "./retrieval";

/**
 * Upcoming meetings, hearings, workshops and office hours, read live from the State Water Board's calendars.
 *
 * In the December 7 interview a groundwater user asked "Are there any SGMA meetings in December 2026?" and
 * "When is the next ... meeting for SGMA?". The agent said it could not find any and gave a meeting that had
 * already happened, while the SGMA Public Meetings page listed GEARS office hours on December 9 and 10. The index
 * holds older copies of these calendars, and a question phrased differently from the flyer's own words did not
 * reach the flyer. So the calendars are read live, like the comment periods, and filtered by today's date and by
 * the subject the visitor named.
 */

const SITE = "https://www.waterboards.ca.gov";

export interface Calendar {
  id: "board" | "sgma";
  name: string;
  url: string;
  /** Subject words every item on this calendar is about (all SGMA calendar items are SGMA items). */
  tags?: string;
}

export const BOARD_CALENDAR: Calendar = { id: "board", name: "Board Meeting Calendar", url: BOARD_CALENDAR_URL };
export const SGMA_CALENDAR: Calendar = {
  id: "sgma",
  name: "SGMA Public Meetings page",
  url: `${SITE}/sgma/public_meetings.html`,
  tags: "sgma groundwater sustainable groundwater management gears subbasin basin gsa",
};

/** A question about meetings, hearings, workshops or office hours. */
export const MEETING_QUESTION =
  /\b(?:meetings?|hearings?|workshops?|office hours|webinars?|listening sessions?|agendas?|board calendar|meeting calendar|(?:public|upcoming) events?|meets?)\b/i;

/** Groundwater / SGMA words: the SGMA calendar is read too. */
export const SGMA_TERMS =
  /\bsgma\b|\bgsas?\b|\bgsps?\b|\bgears\b|\bgroundwater\b|\bsub-?basins?\b|\bprobation(?:ary)?\b|\b(?:kaweah|tule|tulare lake|chowchilla|delta-mendota)\b/i;

export interface Meeting {
  calendar: Calendar["id"];
  /** yyyy-mm-dd */
  date: string;
  /** last day of a multi-day item, yyyy-mm-dd */
  end?: string;
  /** "Wednesday, December 9, 2026, 10:00 a.m. – 1:00 p.m." */
  when: string;
  topic: string;
  basin?: string;
  canceled: boolean;
  links: { label: string; url: string }[];
}

const MONTHS = "january february march april may june july august september october november december".split(" ");
const pad = (n: number | string) => String(n).padStart(2, "0");

const monthName = (yyyymm: string) => `${MONTHS[Number(yyyymm.slice(5, 7)) - 1].replace(/^./, (c) => c.toUpperCase())} ${yyyymm.slice(0, 4)}`;

function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

function rows(table: string): string[][] {
  return table
    .split(/<tr[\s>]/i)
    .slice(1)
    .map((row) => [...row.split(/<\/tr>/i)[0].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]))
    .filter((cells) => cells.length >= 2);
}

function links(cells: string[], base: string): Meeting["links"] {
  const out: Meeting["links"] = [];
  for (const c of cells)
    for (const a of c.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = strip(a[2]);
      if (!label || /^mailto:/i.test(a[1])) continue;
      try {
        out.push({ label, url: new URL(a[1].replace(/&amp;/g, "&"), base).toString() });
      } catch {
        /* a broken link on the page */
      }
    }
  return out;
}

const CANCELED = /\bcancell?ed\b|\bpostponed\b/i;

/** The Board Meeting Calendar: one table per month, after an anchor named "12-2026"; the first cell is the day ("1", "28-30"). */
export function parseBoardCalendar(html: string): Meeting[] {
  const out: Meeting[] = [];
  const parts = html.split(/<a\b[^>]*\bid="(\d{2})-(\d{4})"[^>]*>/i);
  for (let i = 1; i + 2 < parts.length; i += 3) {
    const [mm, yyyy, seg] = [parts[i], parts[i + 1], parts[i + 2]];
    const table = seg.split(/<\/table>/i)[0];
    for (const cells of rows(table)) {
      const day = strip(cells[0]).match(/^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\b/);
      if (!day) continue;
      const date = `${yyyy}-${mm}-${pad(day[1])}`;
      const end = day[2] ? `${yyyy}-${mm}-${pad(day[2])}` : undefined;
      const topic = strip(cells[1]);
      out.push({
        calendar: "board",
        date,
        end,
        when: end ? `${longDate(date)} through ${longDate(end)}` : longDate(date),
        topic,
        canceled: CANCELED.test(topic),
        links: links(cells.slice(2), BOARD_CALENDAR.url),
      });
    }
  }
  return out;
}

/** The SGMA Public Meetings page: a table under each "2026 Calendar" heading; the first cell is "December 9" and the time. */
export function parseSgmaCalendar(html: string): Meeting[] {
  const out: Meeting[] = [];
  const parts = html.split(/<h[1-6][^>]*>\s*(\d{4})\s+Calendar\s*<\/h[1-6]>/i);
  for (let i = 1; i < parts.length; i += 2) {
    const year = parts[i];
    const table = (parts[i + 1] ?? "").split(/<\/table>/i)[0];
    for (const cells of rows(table)) {
      if (cells.length < 3) continue;
      const first = strip(cells[0]);
      const m = first.match(new RegExp(`^(${MONTHS.join("|")})\\s+(\\d{1,2})(?:\\s*[-–]\\s*(\\d{1,2}))?\\s*(.*)$`, "i"));
      if (!m) continue;
      const mm = pad(MONTHS.indexOf(m[1].toLowerCase()) + 1);
      const date = `${year}-${mm}-${pad(m[2])}`;
      const end = m[3] ? `${year}-${mm}-${pad(m[3])}` : undefined;
      const time = m[4].trim();
      const topic = strip(cells[2]);
      out.push({
        calendar: "sgma",
        date,
        end,
        when: `${end ? `${longDate(date)} through ${longDate(end)}` : longDate(date)}${time ? `, ${time}` : ""}`,
        topic,
        basin: strip(cells[1]) || undefined,
        canceled: CANCELED.test(topic) || CANCELED.test(time),
        links: links(cells.slice(3), SGMA_CALENDAR.url),
      });
    }
  }
  return out;
}

const PARSERS: Record<Calendar["id"], (html: string) => Meeting[]> = { board: parseBoardCalendar, sgma: parseSgmaCalendar };

/** The calendars to read for a question: the Board's always, the SGMA page for groundwater questions. */
export const calendarsFor = (question: string): Calendar[] => [BOARD_CALENDAR, ...(SGMA_TERMS.test(question) ? [SGMA_CALENDAR] : [])];

export interface MeetingRead {
  items: Meeting[];
  /** The calendars that were read (a calendar that could not be read is left out, so nothing is claimed about it). */
  read: Calendar[];
}

const cache = new Map<string, { at: number; items: Meeting[] }>();

/** Read the calendars for a question (each cached for 30 minutes per server instance). */
export async function lookupMeetings(question: string, opts: { fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<MeetingRead> {
  const f = opts.fetch ?? fetch;
  const results = await Promise.all(
    calendarsFor(question).map(async (cal) => {
      const hit = cache.get(cal.id);
      if (hit && Date.now() - hit.at < 30 * 60_000) return { cal, items: hit.items };
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 6000);
      try {
        const res = await f(cal.url, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (Water Boards Assistant student prototype)" } });
        if (!res.ok) return undefined;
        const items = PARSERS[cal.id](await res.text());
        if (!items.length) return undefined;
        cache.set(cal.id, { at: Date.now(), items });
        return { cal, items };
      } catch {
        return undefined;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const ok = results.filter((r): r is { cal: Calendar; items: Meeting[] } => !!r);
  return { items: ok.flatMap((r) => r.items), read: ok.map((r) => r.cal) };
}

/** For tests. */
export function clearMeetingCache() {
  cache.clear();
}

const STOP = new Set(
  (
    "the a an and or of for to on in at is are was any there right now next one ones again also else other another upcoming coming soon scheduled schedule when where what which who how " +
    "does do did will can could would should i my we our me us you your this that these those with from about by be been being have has get " +
    "meeting meetings hearing hearings workshop workshops office hours webinar webinars session sessions listening agenda agendas calendar event events " +
    "public board boards state water held hold holding happen happening date dates time times day days month year week weeks meet meets " +
    MONTHS.join(" ")
  ).split(" "),
);
const stem = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w))
    .map(stem);

/** The month the question names ("in December 2026", "this December"), as yyyy-mm. */
export function monthAsked(question: string, today: string): string | undefined {
  const m = question.match(new RegExp(`\\b(${MONTHS.join("|")})\\b(?:\\s+(\\d{4}))?`, "i"));
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  const [ty, tm] = today.split("-").map(Number);
  const year = m[2] ? Number(m[2]) : month >= tm ? ty : ty + 1;
  return `${year}-${pad(month)}`;
}

const SUBJECT_OF: Record<Calendar["id"], (m: Meeting) => string> = {
  board: (m) => `${m.topic} ${SGMA_TERMS.test(m.topic) ? SGMA_CALENDAR.tags : ""}`,
  sgma: (m) => `${m.topic} ${m.basin ?? ""} ${SGMA_CALENDAR.tags}`,
};

const line = (m: Meeting, n?: number) => {
  const notice = m.links.find((l) => /notice|agenda|flyer/i.test(l.label) && !/aviso|español|espanol/i.test(l.label));
  return `${n ? `${n}. ` : "- "}${m.when}: ${m.topic}${m.canceled ? " (CANCELED)" : ""}${m.basin ? ` (basin: ${m.basin})` : ""}${notice ? `. ${notice.label}: ${notice.url}` : ""}`;
};

/**
 * Excerpts for the answer, one per calendar read: the upcoming items on the subject the visitor named (or all
 * upcoming items when they named none), items in the month they named, and the latest item already held,
 * marked so it is never given as the next one. Plus one excerpt per listed item linked to its notice.
 */
export function meetingHits(r: MeetingRead, question: string, todayIn: string, context = ""): Hit[] {
  const today = isoDay(todayIn);
  let subject = words(question);
  if (!subject.length && context) subject = words(context);
  const month = monthAsked(question, today);
  const hits: Hit[] = [];
  const listed: Meeting[] = [];
  for (const cal of r.read) {
    const all = r.items.filter((m) => m.calendar === cal.id).sort((a, b) => a.date.localeCompare(b.date));
    const about = (m: Meeting) => {
      const have = new Set(words(SUBJECT_OF[cal.id](m)));
      return subject.some((w) => have.has(w));
    };
    const relevant = subject.length ? all.filter(about) : all;
    const isPast = (m: Meeting) => (m.end ?? m.date) < today;
    const upcoming = relevant.filter((m) => !isPast(m)).slice(0, 8);
    const inMonth = month ? relevant.filter((m) => m.date.startsWith(month) || (m.end ?? "").startsWith(month)) : [];
    const held = relevant.filter(isPast).slice(-2).reverse();
    const later = upcoming.filter((m) => !inMonth.includes(m));
    const what = subject.length ? `items about "${subject.join(" ")}"` : "items";
    const lines = [
      `UPCOMING MEETINGS (read live from the State Water Board's ${cal.name}, ${cal.url}, on ${today}). Dates and times are as the calendar prints them.`,
      ...(month
        ? inMonth.length
          ? [`${what[0].toUpperCase()}${what.slice(1)} in ${monthName(month)}:`, ...inMonth.map((m, n) => line(m, n + 1) + (isPast(m) ? " (already held)" : ""))]
          : [`No ${what} on this calendar in ${monthName(month)}.`]
        : []),
      ...(later.length
        ? [`${month ? "Later upcoming" : "Upcoming"} ${what} (today or later):`, ...later.map((m, n) => line(m, n + 1))]
        : upcoming.length
          ? []
          : [`No upcoming ${what} on this calendar as of ${today}.`]),
      ...(held.length ? ["Already held (never give these as upcoming):", ...held.map((m) => line(m))] : []),
    ];
    if (subject.length && !upcoming.length && cal.id === "board") {
      const next = all.filter((m) => !isPast(m) && !m.canceled).slice(0, 3);
      if (next.length) lines.push("Next items on the Board Meeting Calendar on any subject:", ...next.map((m) => line(m)));
    }
    if (cal.id === "board") lines.push("This calendar covers the State Water Board. Each regional water board posts its own meetings on its own site.");
    hits.push({
      score: 0,
      chunk: {
        id: `meetings-${cal.id}`,
        sourceId: `meetings-${cal.id}`,
        url: cal.url,
        title: `${cal.name} (read live)`,
        section: "Meetings",
        format: "html",
        heading: `Meetings listed on ${today}`,
        text: lines.join("\n"),
        date: today,
      },
    });
    for (const m of [...(month ? inMonth.filter((x) => !isPast(x)) : []), ...upcoming]) if (!listed.includes(m)) listed.push(m);
  }
  // one excerpt per listed item with a notice or flyer, so the answer can cite it (the same flyer once)
  const seen = new Set<string>();
  for (const m of listed) {
    const notice = m.links.find((l) => /notice|agenda|flyer/i.test(l.label) && !/aviso|español|espanol/i.test(l.label));
    if (!notice || seen.has(notice.url) || seen.size >= 5) continue;
    seen.add(notice.url);
    const same = listed.filter((x) => x.links.some((l) => l.url === notice.url));
    hits.push({
      score: 0,
      chunk: {
        id: `meeting-item-${seen.size}`,
        sourceId: `meeting-item-${seen.size}`,
        url: notice.url,
        title: `${m.topic} (${notice.label.toLowerCase()})`,
        section: "Meetings",
        format: /\.pdf$/i.test(notice.url) ? "pdf" : "html",
        heading: same.map((x) => x.when).join("; "),
        text: same.map((x) => `${x.when}: ${x.topic}${x.basin ? ` (basin: ${x.basin})` : ""}.`).join(" ") + ` ${notice.label}: ${notice.url}`,
        date: today,
      },
    });
  }
  return hits;
}
