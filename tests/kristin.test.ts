import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { answerQuestion, searchAll, type ModelCall } from "../lib/agent";
import { COMMENT_QUESTION, COMMENTS_URL, clearCommentCache, commentHits, isoDay, lookupComments, openItems, parseComments } from "../lib/comments";
import { CONTACT_QUESTION, contactHit, matchContacts } from "../lib/contacts";
import { matchPrograms, PROGRAMS } from "../lib/programs";
import type { Hit } from "../lib/retrieval";
import { labelVersions, versionOf } from "../lib/versions";
import { tinyCorpus } from "./helpers";

// Changes from the December 7 interview with a drinking water policy researcher (see README, "Interview feedback").

const corpus = tinyCorpus();
const WB = "https://www.waterboards.ca.gov";
const PAGE = fs.readFileSync(path.join(__dirname, "fixtures", "comments", "documents-for-public-comment.html"), "utf8");
const TODAY = "2026-12-07";
const pdf = (url: string, text = "Intended Use Plan"): Hit => ({ score: 1, chunk: { id: url, sourceId: url, url, title: "State of California", section: "", format: "pdf", page: 1, text } });

test("the Documents for Public Comment page is read into topics, links and deadlines", () => {
  const items = parseComments(PAGE);
  assert.deepEqual(
    items.map((i) => [i.topic, i.due]),
    [
      ["Utility Wildfire General Order", "2027-01-15"],
      ["Draft FY 2026-27 FEP", "2026-10-30"],
      ["Review of State Plans and Policies", "2026-09-21"],
      ["Final Draft Bay-Delta Plan", "2026-09-18"],
    ],
  );
  assert.equal(items[0].deadline, "01/15/2027 by noon");
  assert.deepEqual(items[0].links[0], { label: "Notice", url: `${WB}/board_info/calendar/docs/2027/jan/notice-utilityorderwksp.pdf` });
  assert.deepEqual(items[3].emails, ["SacDeltaComments@waterboards.ca.gov"]);
  assert.deepEqual(openItems(items, TODAY).map((i) => i.topic), ["Utility Wildfire General Order"], "what is open on December 7");
});

test("what is open today, closed periods on the same subject, and a plain 'none' when nothing is open", () => {
  const items = parseComments(PAGE);
  const [list, first] = commentHits(items, "Is there a comment period for the Bay-Delta Plan?", TODAY);
  assert.match(list.chunk.text, /1\. Utility Wildfire General Order: comments due 01\/15\/2027 by noon/);
  assert.match(list.chunk.text, /Recently closed periods on the same subject:\n- Final Draft Bay-Delta Plan: closed 09\/18\/2026/);
  assert.doesNotMatch(list.chunk.text, /FEP: closed/, "'plan' alone is not the same subject");
  assert.match(list.chunk.text, /regional water board posts its own comment periods/);
  assert.equal(list.chunk.url, COMMENTS_URL);
  assert.equal(first.chunk.url, `${WB}/board_info/calendar/docs/2027/jan/notice-utilityorderwksp.pdf`, "each open period links its notice");
  assert.match(first.chunk.heading ?? "", /Open for comment until 01\/15\/2027 by noon/);
  const later = commentHits(items, "Any open comment periods?", "2027-02-01")[0];
  assert.match(later.chunk.text, /None: every comment deadline on the page has passed as of 2027-02-01/);
  assert.ok(COMMENT_QUESTION.test("Are there any open public comment periods right now?"));
  assert.ok(COMMENT_QUESTION.test("Is there a workshop coming up on the IUP?"));
  assert.ok(!COMMENT_QUESTION.test("How much is the grade 2 wastewater exam?"));
});

test("the live page is fetched once and kept for half an hour", async () => {
  clearCommentCache();
  let calls = 0;
  const fake = (async () => {
    calls++;
    return new Response(PAGE, { status: 200 });
  }) as unknown as typeof fetch;
  assert.equal((await lookupComments({ fetch: fake })).length, 4);
  assert.equal((await lookupComments({ fetch: fake })).length, 4);
  assert.equal(calls, 1);
  clearCommentCache();
  const down = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
  assert.deepEqual(await lookupComments({ fetch: down }), [], "a site outage gives no list, not an error");
  clearCommentCache();
});

test("the server's long date and yyyy-mm-dd give the same open periods", () => {
  assert.equal(isoDay("Monday, December 7, 2026"), "2026-12-07");
  assert.equal(isoDay("2026-12-07"), "2026-12-07");
  assert.equal(isoDay("12/7/2026"), "2026-12-07");
  const items = parseComments(PAGE);
  assert.deepEqual(
    openItems(items, "Monday, December 7, 2026").map((i) => i.topic),
    openItems(items, TODAY).map((i) => i.topic),
  );
  assert.equal(openItems(items, "Monday, December 7, 2026")[0]?.topic, "Utility Wildfire General Order");
});

test("a comment-period question gets today's open periods, and their notices can be linked", async () => {
  let shown = "";
  const notice = `${WB}/board_info/calendar/docs/2027/jan/notice-utilityorderwksp.pdf`;
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    const e = shown.match(/\[E(\d+)\] Utility Wildfire General Order \(notice\)/)?.[1];
    return { text: JSON.stringify({ status: "answered", answer: `One is open: the Utility Wildfire General Order, due 01/15/2027 by noon (${notice}) [E${e}].`, citations: [`E${e}`] }) };
  };
  const r = await answerQuestion([{ role: "user", content: "Are there any open public comment periods at the State Water Board right now?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
    // the server's own format (todayPacific), not yyyy-mm-dd: compared as text it put every deadline in the past
    today: "Monday, December 7, 2026",
    commentLookup: async () => parseComments(PAGE),
  });
  assert.match(shown, /OPEN COMMENT PERIODS \(read live from the State Water Board's Documents for Public Comment page on 2026-12-07/);
  assert.ok(r.answer.includes(notice), "the notice link is kept, since the excerpt prints it");
  assert.ok(r.sources.some((s) => s.url === notice));
  assert.equal(r.debug?.timings?.commentsOpen, 1);
});

test("'who do I contact' gets the office, email and phone from the Contact Us page", () => {
  assert.ok(CONTACT_QUESTION.test("Which office at the Water Board registers residential water treatment devices?"));
  assert.ok(CONTACT_QUESTION.test("Who do I email about a public records request?"));
  assert.ok(!CONTACT_QUESTION.test("How much is the grade 2 wastewater exam?"));
  assert.match(contactHit("Which office registers residential water treatment devices?").chunk.text, /WTDevices@waterboards\.ca\.gov, \(916\) 323-0372/);
  assert.deepEqual(matchContacts("Who do I email about a public records request?").map((c) => c.id), ["public-records"]);
  assert.deepEqual(matchContacts("Who handles lab accreditation for environmental testing?").map((c) => c.id), ["labs-home", "labs-accreditation"]);
  const none = contactHit("Who is in charge of the thing I asked about?").chunk.text;
  assert.match(none, /Regional Water Quality Control Boards/);
  assert.match(none, /Ombudspersons/);
});

test("drafts and older years of a yearly document are labelled, and the newest adopted one comes first", () => {
  const draft = `${WB}/water_issues/programs/grants_loans/srf/docs/2026/draft-2026-27-cwsrf-iup.pdf`;
  const old = `${WB}/water_issues/programs/grants_loans/srf/docs/2026/cwsrf-iup-sfy2025-26-final.pdf`;
  const adopted = `${WB}/water_issues/programs/grants_loans/srf/docs/2026/cwsrf-iup-sfy2026-27-final.pdf`;
  assert.deepEqual(versionOf(draft), { family: "cwsrf iup", year: 2026, yearLabel: "2026-27", draft: true });
  assert.deepEqual(versionOf(`${WB}/water_issues/programs/grants_loans/docs/dwsrf_iup_sfy2021_22_final2.pdf`)?.family, "dwsrf iup");
  assert.equal(versionOf(`${WB}/centralvalley/board_decisions/adopted_orders/fresno/r5-2026-0017_wdrs.pdf`), undefined, "an order number is not a fiscal year");
  // the adopted 2026-27 DWSRF plan and its draft share a file name; the program page labels the draft
  assert.equal(versionOf(`${WB}/drinking_water/services/funding/documents/srf/2026/2026-27-dwsrf-iup.pdf`)?.draft, true);
  assert.equal(versionOf(`${WB}/drinking_water/services/funding/documents/2026/2026-27-dwsrf-iup.pdf`)?.draft, false);

  const r = labelVersions([pdf(old), pdf(`${WB}/x.html`), pdf(draft), pdf(adopted)], "Where is the latest Clean Water SRF intended use plan?");
  assert.deepEqual(r.hits.map((h) => h.chunk.url), [adopted, `${WB}/x.html`, draft, old]);
  assert.match(r.hits[0].chunk.version ?? "", /^NEWEST VERSION/);
  assert.match(r.hits[2].chunk.version ?? "", /^DRAFT \(2026-27\): the adopted 2026-27 version is also in these excerpts/);
  assert.match(r.hits[3].chunk.version ?? "", /^OLDER YEAR \(2025-26\)/);
  assert.equal(r.labelled, 3);
  // the visitor asked for a year: that one first
  assert.equal(labelVersions([pdf(adopted), pdf(old)], "I need the 2025-26 CWSRF IUP").hits[0].chunk.url, old);
  // nothing to label
  assert.equal(labelVersions([pdf(`${WB}/a.pdf`)], "x").labelled, 0);
});

test("the version label reaches the model with each passage", async () => {
  const draft = `${WB}/water_issues/programs/grants_loans/srf/docs/2026/draft-2026-27-cwsrf-iup.pdf`;
  const adopted = `${WB}/water_issues/programs/grants_loans/srf/docs/2026/cwsrf-iup-sfy2026-27-final.pdf`;
  const r = await searchAll([{ role: "user", content: "latest CWSRF intended use plan" }], {
    corpus,
    rewrite: false,
    vectorSearch: async (_qs, _k, o) => (o?.filter ? [] : [pdf(draft, "Draft Intended Use Plan 2026-27"), pdf(adopted, "Intended Use Plan 2026-27")]),
    docFetch: false,
  });
  const a = r.hits.findIndex((h) => h.chunk.url === adopted);
  const d = r.hits.findIndex((h) => h.chunk.url === draft);
  assert.ok(a >= 0 && d > a, "the adopted plan before the draft");
  assert.ok((r.timings.versionLabels ?? 0) >= 2);
});

test("Intended Use Plan questions get the adopted plan's link, the draft it replaced and where earlier years are", () => {
  const ids = (q: string) => matchPrograms([q], []).map((p) => p.id);
  assert.ok(ids("Where can I find the final 2026-27 Drinking Water State Revolving Fund intended use plan?").includes("dwsrf-iup"));
  assert.ok(ids("I want the latest intended use plan for the Clean Water SRF").includes("cwsrf-iup"));
  assert.ok(!ids("I want the latest intended use plan for the Clean Water SRF").includes("dwsrf-iup"));
  assert.deepEqual(ids("Where are the IUPs from the last 5 years and their drafts?").filter((i) => /iup/.test(i)), ["dwsrf-iup", "cwsrf-iup"]);
  const dw = PROGRAMS.find((p) => p.id === "dwsrf-iup")!.text;
  assert.match(dw, /adopted 2026-27 DWSRF IUP, posted 8\/18\/2026/);
  assert.match(dw, /documents\/2026\/2026-27-dwsrf-iup\.pdf/);
  assert.match(dw, /draft 2026-27 IUP posted 6\/23\/2026 has the same file name/);
  assert.match(dw, /2013-14 through 2024-25/);
  assert.ok(matchPrograms(["Are there any open public comment periods right now?"], []).some((p) => p.id === "public-comment-periods"));
  assert.match(PROGRAMS.find((p) => p.id === "water-rights-fees")!.text, /fiscal year 2026-2027.*\$350 plus \$0\.1248 per acre-foot/);
});
