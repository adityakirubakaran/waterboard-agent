import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion, cleanList, formatExcerpts, searchAll, type ModelCall } from "../lib/agent";
import { cacheKey } from "../lib/answerCache";
import { matchPrograms, PROGRAMS } from "../lib/programs";
import type { Hit } from "../lib/retrieval";
import { AnswerStream } from "../lib/streamAnswer";
import { tinyCorpus } from "./helpers";

const corpus = tinyCorpus();

/** Feed a JSON reply to the stream one small piece at a time, as the model would. */
function streamPieces(json: string, size: number): string {
  const s = new AnswerStream();
  let out = "";
  for (let i = 0; i < json.length; i += size) out += s.push(json.slice(i, i + size));
  return out;
}

test("the answer text streams out of the model's JSON, escapes and all", () => {
  const json = JSON.stringify({
    status: "answered",
    answer: 'The fee is $81 [E1].\nNext step: email "dwopcertprogram@waterboards.ca.gov" [E2, E3].',
    citations: ["E1"],
  });
  for (const size of [1, 2, 3, 7, 50]) {
    assert.equal(streamPieces(json, size), 'The fee is $81.\nNext step: email "dwopcertprogram@waterboards.ca.gov".', `piece size ${size}`);
  }
});

test("a stream that never reaches the answer yields nothing", () => {
  const s = new AnswerStream();
  assert.equal(s.push('{"status":"answ'), "");
  assert.equal(s.push('ered","citations":[]'), "");
});

test("program cards follow the visitor's words, then the pages found", () => {
  const ids = (turns: string[], hits: Hit[] = []) => matchPrograms(turns, hits).map((p) => p.id);
  assert.deepEqual(ids(["We're building a house on a 2-acre lot and will be grading most of it. What do we need for storm water?"]).slice(0, 1), [
    "construction-stormwater",
  ]);
  assert.ok(ids(["Our well failed its nitrate test and we can't afford a treatment system. What funding can we apply for?"]).includes("drinking-water-srf"));
  assert.ok(ids(["We're a small city and need to upgrade our sewage treatment plant. What funding is there?"]).includes("clean-water-srf"));
  assert.ok(ids(["I hold a water right license and want to move the point of diversion."]).includes("water-rights"));
  assert.ok(ids(["There's oily stuff pouring into the storm drain on my street right now. Who do I tell?"]).includes("report-pollution"));
  // a follow-up keeps the earlier turn's program, and the location brings its regional board
  const tahoe = ids(["I'm grading a 3-acre site in Sacramento. Do I need storm water coverage?", "What if the site were at Lake Tahoe instead?"]);
  assert.ok(tahoe.includes("lahontan") && tahoe.includes("construction-stormwater"));
  // a page from the program's folder brings the card even when the words don't
  const hit: Hit = { score: 1, chunk: { id: "x", sourceId: "x", url: "https://www.waterboards.ca.gov/water_issues/programs/ust/faq.html", title: "UST", section: "", format: "html", text: "t" } };
  assert.ok(ids(["what does low risk closure mean"], [hit]).includes("ust-cleanup"));
  assert.ok(matchPrograms(["hello"]).length === 0);
});

test("every program card points at a Water Boards page and names a contact or a place to apply", () => {
  for (const p of PROGRAMS) {
    assert.match(p.url, /^https:\/\/www\.waterboards\.ca\.gov\//, p.id);
    assert.ok(/@waterboards\.ca\.gov|\(\d{3}\)|\d{3}-\d{4}|SMARTS|FAAST|CalWATRS|Portal|GeoTracker|Contact the Fund/.test(p.text), p.id);
  }
});

test("program cards are shown to the model and can be cited", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    const n = shown.split("\n\n---\n\n").findIndex((block) => block.includes("program directory"));
    return {
      text: JSON.stringify({
        status: "answered",
        answer: "You need the Construction Stormwater General Permit. Next step: apply in SMARTS.",
        citations: ["E1", `E${n + 1}`],
        follow_ups: ["How much is the permit fee?", "How much is the permit fee?", "https://bad.example.com"],
      }),
    };
  };
  const r = await answerQuestion([{ role: "user", content: "I'm grading a 2-acre lot to build a house. What do I need for storm water?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
  });
  assert.match(shown, /program directory/);
  assert.ok(r.sources.some((s) => s.url.endsWith("/stormwater/construction.html") && !s.title.includes("program directory")));
  assert.deepEqual(r.followUps, ["How much is the permit fee?"]);
  assert.ok(r.debug?.programCards?.includes("program-construction-stormwater"));
});

test("a clarifying question comes back with answer choices and no follow-ups", async () => {
  const r = await answerQuestion([{ role: "user", content: "I'm looking for funding for a project. How do I apply?" }], {
    corpus,
    rewrite: false,
    vectorSearch: false,
    model: async () => ({
      text: JSON.stringify({ status: "clarify", answer: "Is it a drinking water project or a wastewater project?", citations: [], follow_ups: ["x"], options: ["Drinking water", "Wastewater or sewer"] }),
    }),
  });
  assert.equal(r.status, "clarify");
  assert.deepEqual(r.options, ["Drinking water", "Wastewater or sewer"]);
  assert.deepEqual(r.followUps, []);
});

test("the answer streams to the visitor and the final answer is clean", async () => {
  const pieces: string[] = [];
  const reply = JSON.stringify({ status: "answered", answer: "The Grade 2 certificate is $100 [E1].", citations: ["E1"], follow_ups: [] });
  const model: ModelCall = async (_s, _c, onText) => {
    for (let i = 0; i < reply.length; i += 5) onText?.(reply.slice(i, i + 5));
    return { text: reply };
  };
  const r = await answerQuestion([{ role: "user", content: "How much is the grade 2 drinking water certificate?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
    onDelta: (t) => pieces.push(t),
  });
  assert.equal(pieces.join(""), "The Grade 2 certificate is $100.");
  assert.equal(r.answer, "The Grade 2 certificate is $100.");
  assert.ok((r.debug?.timings?.totalMs ?? -1) >= 0);
});

test("a slow query rewrite does not hold up the search", async () => {
  const started = Date.now();
  const r = await searchAll([{ role: "user", content: "Can I pay by credit card?" }], {
    corpus,
    vectorSearch: false,
    rewrite: () => new Promise((resolve) => setTimeout(() => resolve(["never used"]), 60_000)),
  });
  assert.ok(Date.now() - started < 4000, "gave up on the rewrite");
  assert.ok(r.hits.length > 0);
  assert.ok(!r.queries.includes("never used"));
});

test("the full-site search starts before the rewrite finishes, and rewritten queries are searched too", async () => {
  const calls: string[][] = [];
  let rewriteDone = false;
  const r = await searchAll([{ role: "user", content: "pay renewal" }], {
    corpus,
    vectorSearch: async (qs) => {
      calls.push([...qs, rewriteDone ? "after" : "before"]);
      return [];
    },
    rewrite: async () => {
      await new Promise((res) => setTimeout(res, 50));
      rewriteDone = true;
      return ["drinking water operator certification payment credit card"];
    },
  });
  assert.equal(calls[0].at(-1), "before");
  assert.ok(calls.some((c) => c.includes("drinking water operator certification payment credit card")));
  assert.equal(r.hits[0].chunk.sourceId, "S002");
});

test("older documents are marked when a newer one is in the same set", () => {
  const h = (url: string, date?: string): Hit => ({ score: 1, chunk: { id: url, sourceId: "x", url, title: "T", section: "", format: "pdf", text: "Send comments by fax.", date } });
  const text = formatExcerpts(undefined, [
    h("https://www.waterboards.ca.gov/board_info/agendas/2026/oct/10062026-agenda.pdf"),
    h("https://www.waterboards.ca.gov/public_notices/2021/notice.pdf"),
    h("https://www.waterboards.ca.gov/water_issues/programs/stormwater/igp_20140057dwq.html", "07/01/2026"),
  ]);
  const blocks = text.split("\n\n---\n\n");
  assert.ok(!blocks[0].includes("OLDER DOCUMENT"));
  assert.match(blocks[1], /OLDER DOCUMENT \(2021\)/);
  assert.ok(!blocks[2].includes("OLDER DOCUMENT"), "an order number in the address is not a date");
});

test("follow-up lists are trimmed, de-duplicated and capped", () => {
  assert.deepEqual(cleanList(["A?", "a?", "", "B [E2]?", "C?", "D?"], 3), ["A?", "B ?", "C?"]);
  assert.deepEqual(cleanList("nope", 3), []);
});

test("the answer cache key depends on the words, the day and the whole conversation", () => {
  const q = [{ role: "user" as const, content: "When is my annual water use report due?" }];
  const same = [{ role: "user" as const, content: "  when is my annual water-use report due ? " }];
  assert.equal(cacheKey(q, "Monday"), cacheKey(same, "Monday"));
  assert.notEqual(cacheKey(q, "Monday"), cacheKey(q, "Tuesday"));
  assert.notEqual(cacheKey(q, "Monday"), cacheKey([{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello" }, ...q], "Monday"));
});

test("a fee question searches inside the fee schedule it found", async () => {
  const sched = "https://www.waterboards.ca.gov/resources/fees/stakeholder/docs/fee-schedule-summary.pdf";
  const mk = (id: string, text: string, url = sched): Hit => ({ score: 1, chunk: { id, sourceId: id, url, title: "Fee Schedule Summary", section: "", format: "pdf", page: 1, text } });
  const filters: (string | undefined)[] = [];
  const r = await searchAll([{ role: "user", content: "How much does it cost to register a small stock pond?" }], {
    corpus,
    rewrite: false,
    vectorSearch: async (_qs, _k, o) => {
      filters.push(o?.filter);
      return o?.filter ? [mk("row", "Livestock Stockpond registration filing fee $250")] : [mk("top", "Fee schedule summary, permits and licenses")];
    },
  });
  assert.ok(filters.some((f) => f?.includes("fee-schedule-summary.pdf")));
  assert.ok(r.hits.slice(0, 3).some((h) => h.chunk.text.includes("$250")));
});

test("a question that belongs to a program is also searched inside that program's pages", async () => {
  const WB = "https://www.waterboards.ca.gov";
  const mk = (id: string, url: string, text: string): Hit => ({ score: 1, chunk: { id, sourceId: id, url, title: id, section: "", format: "pdf", page: 1, text } });
  // the unfiltered search returns 20 NPDES orders that mention wastewater treatment plants
  const noise = Array.from({ length: 20 }, (_, i) => mk(`npdes${i}`, `${WB}/centralvalley/board_decisions/adopted_orders/r5-${i}.pdf`, `Order R5-${i} wastewater treatment plant`));
  const filters: string[] = [];
  const r = await searchAll([{ role: "user", content: "What is the examination application fee for the Grade II Wastewater Treatment Plant Operator certificate?" }], {
    corpus,
    rewrite: false,
    vectorSearch: async (_qs, _k, o) => {
      if (!o?.filter) return noise;
      filters.push(o.filter);
      return o.filter.includes("/water_issues/programs/operator_certification/")
        ? [mk("exam-app", `${WB}/water_issues/programs/operator_certification/docs/forms/exam-app.pdf`, "Grade II Exam $382 Re-Exam $270")]
        : [];
    },
  });
  assert.ok(filters.some((f) => f === "url GLOB '*/water_issues/programs/operator_certification/*'"), filters.join(" | "));
  // a "treatment plant operator" asking about wastewater is not sent to the drinking water program
  assert.ok(!filters.some((f) => f.includes("/drinking_water/certlic/")), filters.join(" | "));
  assert.ok(r.hits.slice(0, 3).some((h) => h.chunk.text.includes("$382")));
  assert.equal(r.timings.programRows, 1);
});

test("program cards: FAAST, two-turn requests and stock pond fees", () => {
  const ids = (turns: string[]) => matchPrograms(turns).map((p) => p.id);
  assert.deepEqual(ids(["I submitted my loan application in FAAST a few months ago. Has it been approved yet?"]).slice(0, 2), ["clean-water-srf", "drinking-water-srf"]);
  assert.ok(ids(["I'm looking for funding for a project. How do I apply?", "We're a small city and need to upgrade our sewage treatment plant."]).includes("clean-water-srf"));
  assert.deepEqual(ids(["How much does it cost to register a small stock pond for my cattle?"]).slice(0, 2), ["water-rights", "water-rights-fees"]);
  assert.ok(!ids(["How do I renew my Grade II wastewater treatment plant operator certificate?"]).includes("dw-operators"));
  assert.ok(ids(["How do I renew my T2 treatment operator certificate?"]).includes("dw-operators"));
});

test("named systems, emails, phones and typed addresses in an answer become links", async () => {
  const { linkSegments } = await import("../lib/systems");
  const segs = linkSegments(
    "Sign in to the California Water Accounting, Tracking, and Reporting System (CalWATRS) portal to migrate your records, or email CalWATRS-Help@waterboards.ca.gov or call (916) 341-5333. Apply in SMARTS or FAAST, check GeoTracker (GeoTracker@waterboards.ca.gov), file CalEPA's online complaint form, or visit calwatrs.waterboards.ca.gov.",
  );
  const links = segs.filter((s) => s.href).map((s) => [s.text, s.href]);
  assert.deepEqual(links, [
    ["California Water Accounting, Tracking, and Reporting System (CalWATRS) portal", "https://calwatrs.waterboards.ca.gov/portal/s"],
    ["CalWATRS-Help@waterboards.ca.gov", "mailto:CalWATRS-Help@waterboards.ca.gov"],
    ["(916) 341-5333", "tel:9163415333"],
    ["SMARTS", "https://smarts.waterboards.ca.gov/"],
    ["FAAST", "https://faast.waterboards.ca.gov/"],
    ["GeoTracker", "https://geotracker.waterboards.ca.gov/"],
    ["GeoTracker@waterboards.ca.gov", "mailto:GeoTracker@waterboards.ca.gov"],
    ["CalEPA's online complaint form", "https://calepa.my.salesforce-sites.com/complaints/Complaint"],
    ["calwatrs.waterboards.ca.gov", "https://calwatrs.waterboards.ca.gov"],
  ]);
  assert.equal(segs.map((s) => s.text).join(""), segs.map((s) => s.text).join(""));
});

test("full-site search uses the hybrid result when it is quick and the dense one when it is slow", async () => {
  const { upstashSearch } = await import("../lib/vectorStore");
  const row = (id: string) => ({ id, data: `Title\ntext ${id}`, metadata: { url: `https://www.waterboards.ca.gov/${id}.html`, title: id, format: "html" as const, sourceId: id } });
  const fake = (hybridMs: number, denseMs: number) => ({
    query: (async (req: { queryMode?: string }) => {
      const hybrid = req.queryMode === "HYBRID";
      await new Promise((r) => setTimeout(r, hybrid ? hybridMs : denseMs));
      return [row(hybrid ? "hybrid" : "dense")];
    }) as never,
  });
  const quick = await upstashSearch(["q"], 5, { recent: false, mode: "auto", index: fake(100, 20) });
  assert.equal(quick[0].chunk.id, "hybrid");
  const stats = { plainMs: [] as number[] } as { plainMs: number[]; sparseWins?: number };
  const t0 = Date.now();
  const slow = await upstashSearch(["q"], 5, { recent: false, mode: "auto", index: fake(10_000, 20), stats });
  assert.equal(slow[0].chunk.id, "dense");
  assert.ok(Date.now() - t0 < 2500, "did not wait for the slow hybrid query");
  assert.equal(stats.sparseWins, 1);
  const failing = { query: (async (req: { queryMode?: string }) => { if (req.queryMode === "HYBRID") throw new Error("boom"); await new Promise((r) => setTimeout(r, 30)); return [row("dense")]; }) as never };
  const r = await upstashSearch(["q"], 5, { recent: false, mode: "auto", index: failing });
  assert.equal(r[0].chunk.id, "dense");
  // the default sends dense queries only
  const modes: string[] = [];
  const spy = { query: (async (req: { queryMode?: string }) => { modes.push(String(req.queryMode)); return [row("dense")]; }) as never };
  await upstashSearch(["q", "q2"], 5, { index: spy });
  assert.deepEqual([...new Set(modes)], ["DENSE"]);
});
