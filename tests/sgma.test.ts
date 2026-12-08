import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { answerQuestion, type ModelCall } from "../lib/agent";
import {
  BOARD_CALENDAR,
  calendarsFor,
  clearMeetingCache,
  lookupMeetings,
  MEETING_QUESTION,
  meetingHits,
  monthAsked,
  parseBoardCalendar,
  parseSgmaCalendar,
  SGMA_CALENDAR,
} from "../lib/meetings";
import { matchPrograms } from "../lib/programs";
import { officialTermsQuery } from "../lib/queryTerms";
import { tinyCorpus } from "./helpers";

// Changes from the December 7 interview with a groundwater user (see README, "Interview feedback").

const corpus = tinyCorpus();
const WB = "https://www.waterboards.ca.gov";
const FIX = path.join(__dirname, "fixtures", "meetings");
const BOARD = fs.readFileSync(path.join(FIX, "board-calendar-excerpt.html"), "utf8");
const SGMA = fs.readFileSync(path.join(FIX, "sgma-public-meetings-excerpt.html"), "utf8");
const TODAY = "Monday, December 7, 2026"; // the server's own format
const FLYER = `${WB}/sgma/docs/202611-office-hours-flyer-en.pdf`;
const read = () => ({ items: [...parseBoardCalendar(BOARD), ...parseSgmaCalendar(SGMA)], read: [BOARD_CALENDAR, SGMA_CALENDAR] });

test("the Board Meeting Calendar is read by month, with cancellations and links to the notices", () => {
  const items = parseBoardCalendar(BOARD);
  assert.equal(items.length, 15);
  const tule = items.find((m) => m.date === "2026-04-21")!;
  assert.match(tule.topic, /eight groundwater sustainability agencies in the Tule Subbasin/);
  assert.deepEqual(tule.links[0], { label: "Notice", url: `${WB}/board_info/calendar/docs/2026/apr/notice-tuleexclusions-03192026.pdf` });
  const dec15 = items.find((m) => m.date === "2026-12-15")!;
  assert.equal(dec15.canceled, true);
  assert.equal(items.at(-1)!.date, "2027-01-06", "January after December is the next year");
  assert.equal(items.at(-1)!.when, "Wednesday, January 6, 2027");
});

test("the SGMA Public Meetings page gives date, time, basin and flyer; the year comes from the heading", () => {
  const items = parseSgmaCalendar(SGMA);
  assert.deepEqual(
    items.map((m) => [m.date, m.topic]),
    [
      ["2026-03-26", "Virtual public training for groundwater pumpers and agents on Zoom."], // its anchor says 2025
      ["2026-09-15", "Board Meeting Agenda Item to Consider Adopting Revisions to SGMA Fee Regulations"],
      ["2026-11-17", "In-person GEARS Office Hours in Corcoran"],
      ["2026-11-18", "In-person GEARS Office Hours in Porterville"],
      ["2026-12-09", "In-person GEARS Office Hours in Pixley"],
      ["2026-12-09", "In-person GEARS Office Hours in Allensworth"],
      ["2026-12-10", "In-person GEARS Office Hours in Lemoore"],
    ],
  );
  const pixley = items[4];
  assert.equal(pixley.when, "Wednesday, December 9, 2026, 10:00 a.m. – 1:00 p.m.");
  assert.equal(pixley.basin, "Tule and Tulare Lake");
  assert.deepEqual(pixley.links[0], { label: "Notice", url: FLYER });
});

test("which questions read which calendars", () => {
  assert.ok(MEETING_QUESTION.test("Are there any SGMA meetings in December 2026?"));
  assert.ok(MEETING_QUESTION.test("When is the next BEARS meeting for SGMA?"));
  assert.ok(MEETING_QUESTION.test("When are the GEARS office hours?"));
  assert.ok(!MEETING_QUESTION.test("How many GSA are in Kaweah Subbasin?"));
  assert.deepEqual(calendarsFor("When is the next board meeting for SGMA?").map((c) => c.id), ["board", "sgma"]);
  assert.deepEqual(calendarsFor("When is the next Kaweah hearing?").map((c) => c.id), ["board", "sgma"]);
  assert.deepEqual(calendarsFor("When is the next board meeting?").map((c) => c.id), ["board"]);
  assert.equal(monthAsked("Are there any SGMA meetings in December 2026?", "2026-12-07"), "2026-12");
  assert.equal(monthAsked("anything in March?", "2026-12-07"), "2027-03", "a month already past means next year");
});

test("'any SGMA meetings in December?' lists the December office hours and marks November's as already held", () => {
  const [board, sgma, flyer] = meetingHits(read(), "Are there any SGMA meetings in December 2026?", TODAY);
  assert.match(board.chunk.text, /No items about "sgma" on this calendar in December 2026/);
  assert.match(board.chunk.text, /Already held[^]*April 21, 2026/);
  assert.equal(sgma.chunk.url, SGMA_CALENDAR.url);
  assert.match(sgma.chunk.text, /^UPCOMING MEETINGS \(read live from the State Water Board's SGMA Public Meetings page, .* on 2026-12-07\)/);
  assert.match(sgma.chunk.text, /in December 2026:\n1\. Wednesday, December 9, 2026, 10:00 a\.m\. – 1:00 p\.m\.: In-person GEARS Office Hours in Pixley/);
  assert.match(sgma.chunk.text, /3\. Thursday, December 10, 2026, 9:00 a\.m\. – 2:00 p\.m\.: In-person GEARS Office Hours in Lemoore/);
  const held = sgma.chunk.text.split("Already held")[1];
  assert.match(held, /November 18, 2026[^]*November 17, 2026/, "the latest past items, newest first, after the warning");
  assert.ok(!sgma.chunk.text.split("Already held")[0].includes("November"), "no past item among the upcoming ones");
  assert.equal(flyer.chunk.url, FLYER, "the flyer can be cited");
  assert.match(flyer.chunk.text, /Pixley[^]*Allensworth[^]*Lemoore/);
});

test("'next board meeting for SGMA' says no SGMA item is on the Board calendar and gives the SGMA page's next items", () => {
  const [board, sgma] = meetingHits(read(), "When is the next board meeting for SGMA?", TODAY);
  assert.match(board.chunk.text, /No upcoming items about "sgma" on this calendar as of 2026-12-07/);
  assert.match(board.chunk.text, /Next items on the Board Meeting Calendar on any subject:\n- Tuesday, December 8, 2026: Los Angeles Green Schools Discussion/);
  assert.ok(!/Board Meeting - Canceled/.test(board.chunk.text.split("on any subject:")[1]), "a canceled meeting is not given as the next one");
  assert.match(sgma.chunk.text, /Upcoming items about "sgma" \(today or later\):\n1\. Wednesday, December 9, 2026/);
});

test("a follow-up without a subject takes it from the previous question", () => {
  const [, sgma] = meetingHits(read(), "When is the next one?", TODAY, "Are there any GEARS office hours?");
  assert.match(sgma.chunk.text, /Upcoming items about "gear"/);
});

test("a calendar that cannot be read is left out, so nothing is claimed about it", async () => {
  clearMeetingCache();
  const f = (async (url: string) =>
    String(url).includes("/sgma/") ? new Response(SGMA, { status: 200 }) : new Response("", { status: 503 })) as unknown as typeof fetch;
  const r = await lookupMeetings("Are there any SGMA meetings in December 2026?", { fetch: f });
  assert.deepEqual(r.read.map((c) => c.id), ["sgma"]);
  assert.equal(meetingHits(r, "Are there any SGMA meetings in December 2026?", TODAY)[0].chunk.url, SGMA_CALENDAR.url);
  clearMeetingCache();
  const down = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
  assert.deepEqual((await lookupMeetings("When is the next board meeting?", { fetch: down })).read, []);
  clearMeetingCache();
});

test("a meeting question gets the live calendars, and the flyer link survives in the answer", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    const e = shown.match(/\[E(\d+)\] In-person GEARS Office Hours in Pixley \(notice\)/)?.[1];
    return {
      text: JSON.stringify({
        status: "answered",
        answer: `Yes: GEARS office hours on December 9 in Pixley and Allensworth and December 10 in Lemoore (${FLYER}) [E${e}].`,
        citations: [`E${e}`],
      }),
    };
  };
  const r = await answerQuestion([{ role: "user", content: "Are there any SGMA meetings in December 2026?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
    commentLookup: false,
    today: TODAY,
    meetingLookup: async () => read(),
  });
  assert.match(shown, /UPCOMING MEETINGS \(read live from the State Water Board's SGMA Public Meetings page/);
  assert.ok(r.answer.includes(FLYER));
  assert.ok(r.sources.some((s) => s.url === FLYER));
  assert.deepEqual(r.debug?.timings?.meetingCalendars, ["board", "sgma"]);
});

test("'which GSA is my farm in' brings the SGMA card with the GSA Map Viewer, and acronyms get the site's words", () => {
  const card = matchPrograms(["Which GSA is my farm in?"], []).find((c) => c.id === "sgma");
  assert.ok(card, "SGMA card");
  assert.match(card!.text, /GSA Map Viewer \(https:\/\/sgma\.water\.ca\.gov\/webgis\/index\.jsp\?appid=gasmaster&rz=true\)/);
  assert.match(card!.text, /SGMA@waterboards\.ca\.gov, 916-322-6508/);
  assert.match(officialTermsQuery("How many GSA are in Kaweah Subbasin?")!, /groundwater sustainability agency/);
  const gears = officialTermsQuery("When is the next GEARS meeting for SGMA?")!;
  assert.match(gears, /Sustainable Groundwater Management Act/);
  assert.match(gears, /Extraction Annual Reporting System/);
});
