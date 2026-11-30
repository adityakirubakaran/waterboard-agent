import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion, searchAll, type ModelCall } from "../lib/agent";
import {
  conversationOrders,
  findFlowMgd,
  findInvoiceNumbers,
  findOrders,
  findWdid,
  findWdidsTyped,
  buildOrderIndex,
  orderFilter,
  orderOfFile,
  supersededOrder,
} from "../lib/documents";
import { orderFiles } from "../lib/orderFiles";
import { feeEstimateHit, npdesFee } from "../lib/fees";
import { INVOICE_SEARCH_URL, invoiceHit, lookupInvoices, parseInvoiceRows, type InvoiceRow } from "../lib/invoices";
import { matchPrograms } from "../lib/programs";
import type { Hit } from "../lib/retrieval";
import { linkSegments } from "../lib/systems";
import { tinyCorpus } from "./helpers";

// Changes from the November 30 interview with a city wastewater manager (see README, "Interview feedback").

const corpus = tinyCorpus();
const WB = "https://www.waterboards.ca.gov";
const CURRENT = `${WB}/centralcoast/board_decisions/adopted_orders/2024/r3-2024-0001.pdf`;
const OLD = `${WB}/centralcoast/board_decisions/adopted_orders/2014/2014_0033_order_tso.pdf`;
const mk = (id: string, url: string, text: string, page = 1): Hit => ({
  score: 1,
  chunk: { id, sourceId: id, url, title: "California Regional Water Quality Control Board", section: "", format: "pdf", page, text },
});

test("order numbers are found however they are written", () => {
  assert.deepEqual(findOrders("Help me find R3-2024-0001 (NPDES permit for the City of San Luis Obispo)").map((o) => o.id), ["R3-2024-0001"]);
  assert.deepEqual(findOrders("this Order supersedes Order R3 - 2014 - 0033 , except").map((o) => o.id), ["R3-2014-0033"]);
  assert.deepEqual(findOrders("our permit is R5 2025 0042").map((o) => o.id), ["R5-2025-0042"]);
  assert.deepEqual(findOrders("the 2013 small MS4 permit, Order WQ 2013-0001-DWQ").map((o) => o.id), ["WQ 2013-0001-DWQ"]);
  // the visitor's own turns come before numbers the assistant mentioned
  const convo = [
    { role: "user", content: "Help me find R3-2024-0001" },
    { role: "assistant", content: "It replaced Order R3-2014-0033." },
    { role: "user", content: "What changed from the previous permit?" },
  ];
  assert.deepEqual(conversationOrders(convo).map((o) => o.id), ["R3-2024-0001", "R3-2014-0033"]);
});

test("the filter finds an order's files under each naming the regional boards use", () => {
  const f = orderFilter(findOrders("R3-2014-0033")[0]);
  assert.match(f, /url GLOB '\*\/centralcoast\/\*' AND \(/);
  for (const form of ["r3-2014-0033", "2014-0033", "2014_0033"]) assert.ok(f.includes(`'*${form}*'`), form);
  assert.ok(orderFilter(findOrders("WQ 2013-0001-DWQ")[0]).includes("2013-0001-dwq"));
});

test("facts the permit prints: the order it replaced, its WDID and its permitted flow", () => {
  const cur = findOrders("R3-2024-0001")[0];
  assert.equal(supersededOrder(["THEREFORE, IT IS HEREBY ORDERED that this Order supersedes Order R3 - 2014 - 0033 , except for enforcement"], cur)?.id, "R3-2014-0033");
  assert.equal(findWdid("Table F - 1 . Facility Information WDID 3 400107001 Discharger City of San Luis Obispo"), "3 400107001");
  assert.deepEqual(findWdidsTyped("our WDID is 3 400107001"), ["3 400107001"]);
  assert.equal(findFlowMgd(["lbs/day = pollutant concentration (mg/L) * permitted flow ( 5. 4 MGD) * conversion factor (8.34)"])?.mgd, 5.4);
  // the discharge prohibition, in the first 40 pages (the part of the PDF that is in the index)
  assert.equal(findFlowMgd(["3.7. The average dry weather daily discharge flow shall not exceed 5.4 million gallons\nper day (MGD)."])?.mgd, 5.4);
  assert.equal(findFlowMgd(["Discharge of average dry weather flows in excess of 2.5 MGD is prohibited."])?.mgd, 2.5);
  assert.deepEqual(findInvoiceNumbers("Invoice WD-0213791 for NPDES CA0049224"), ["WD0213791"]);
});

test("the NPDES fee estimate reproduces the City of San Luis Obispo's invoice", () => {
  assert.equal(npdesFee(5.4), 38287.2);
  assert.equal(npdesFee(500), 907519); // capped
  const hit = feeEstimateHit({ mgd: 5.4, flowSource: "Order R3-2024-0001", pretreatment: true, recycledWater: "non-potable" });
  assert.match(hit.chunk.text, /\$3,630 \+ \$6,418 × 5\.4 = \$38,287\.20/);
  assert.match(hit.chunk.text, /Estimated total: \$51,087\.20/);
  assert.match(hit.chunk.heading ?? "", /FEE ESTIMATE/);
  assert.match(hit.chunk.url, /fy2627-wq-feeschedule\.pdf/);
});

const ROW = (fy: string, inv: string, amount: string, type: string, status = "DONE - PAID") =>
  `<tr data-ri="0" class="ui-widget-content"><td role="gridcell">3 400107001</td><td>${fy}</td><td>${inv}</td><td>11/24/2020</td><td>${amount}</td><td>${amount}</td><td>0</td><td>${status}</td><td>12/30/2020</td><td>${type}</td><td>3</td><td>SAN LUIS OBISPO WWTP</td><td>35 PRADO</td><td>SAN LUIS OBISPO, CA  93401</td></tr>`;

test("invoice search results are read and summarized newest first", () => {
  const rows = parseInvoiceRows(ROW("20", "WD0180679", "38163", "ANNUAL WDR") + ROW("26", "WD0323800", "51087", "ANNUAL WDR", "BILLED - UNPAID") + ROW("25", "AL0002800", "30000", "FINES AND PENALTIES"));
  assert.equal(rows.length, 3);
  assert.equal(rows[1].amount, 51087);
  const hit = invoiceHit(rows, "WDID 3 400107001", "November 30, 2026");
  assert.match(hit.chunk.text, /Facility: SAN LUIS OBISPO WWTP, 35 PRADO/);
  const t = hit.chunk.text;
  assert.ok(t.indexOf("WD0323800") < t.indexOf("WD0180679"), "newest annual invoice first");
  assert.match(t, /Other invoices[\s\S]*AL0002800/);
  assert.equal(hit.chunk.url, INVOICE_SEARCH_URL);
});

test("the live invoice lookup opens the form, searches, then asks for every row", async () => {
  const calls: { method: string; body: string; cookie?: string; faces?: string }[] = [];
  const fake = (async (_url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ method: init?.method ?? "GET", body: String(init?.body ?? ""), cookie: headers.cookie, faces: headers["Faces-Request"] });
    if (!init?.method) return new Response('<input type="hidden" name="javax.faces.ViewState" value="vs-1" />', { headers: { "set-cookie": "JSESSIONID=abc; Path=/infofees" } });
    if (!headers["Faces-Request"]) return new Response(`<input name="javax.faces.ViewState" value="vs-2" />${ROW("20", "WD0180679", "38163", "ANNUAL WDR")}`);
    return new Response(`<partial-response><![CDATA[${ROW("20", "WD0180679", "38163", "ANNUAL WDR")}${ROW("26", "WD0323800", "51087", "ANNUAL WDR")}]]></partial-response>`);
  }) as typeof fetch;
  const rows = await lookupInvoices({ wdid: "3 400107001" }, { fetch: fake });
  assert.equal(rows?.length, 2);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].cookie, "JSESSIONID=abc");
  assert.match(calls[1].body, /infofeesForm%3Awdid=3\+400107001/);
  assert.match(calls[1].body, /ViewState=vs-1/);
  assert.equal(calls[2].faces, "partial/ajax");
  assert.match(calls[2].body, /feesInfo_rows=100/);
  assert.match(calls[2].body, /ViewState=vs-2/);
  // an unreachable site gives no rows instead of an error
  assert.equal(await lookupInvoices({ wdid: "x" }, { fetch: (async () => Promise.reject(new Error("down"))) as typeof fetch }), undefined);
});

test("a named order is searched inside its own file, and 'what changed' also searches the order it replaced", async () => {
  const filters: string[] = [];
  const r = await searchAll(
    [
      { role: "user", content: "Help me find R3-2024-0001 (NPDES permit for the City of San Luis Obispo)" },
      { role: "assistant", content: "Order R3-2024-0001 is the permit for the Water Resource Recovery Facility." },
      { role: "user", content: "Tell me what changed between this NPDES permit and the previous permit" },
    ],
    {
      corpus,
      rewrite: false,
      vectorSearch: async (_qs, _k, o) => {
        if (!o?.filter) return [mk("noise", `${WB}/centralvalley/x.pdf`, "unrelated wastewater order")];
        filters.push(o.filter);
        if (o.filter.includes("2024-0001"))
          return [
            mk("cur-1", CURRENT, "IT IS HEREBY ORDERED that this Order supersedes Order R3 - 2014 - 0033 , except for enforcement purposes", 6),
            mk("cur-2", CURRENT, "The previous Order did not establish an effluent limitation for un-ionized ammonia.", 125),
          ];
        if (o.filter.includes("2014_0033")) return [mk("old-1", OLD, "Order R3-2014-0033 effluent limitations for fecal coliform", 11)];
        return [];
      },
    },
  );
  assert.ok(filters.some((f) => f.includes("2024_0001")));
  assert.ok(filters.some((f) => f.includes("2014_0033")), "searched inside the replaced order");
  assert.equal(r.docs?.previous?.id, "R3-2014-0033");
  assert.match(r.hits[0].chunk.heading ?? "", /From Order R3-2024-0001, the current order/);
  assert.ok(r.hits.some((h) => /the order that R3-2024-0001 replaced/.test(h.chunk.heading ?? "")));
  assert.ok((r.timings.docRows ?? 0) >= 3);
});

// The whole file, as the index stores it: passage n of a file has id "<file id>-n".
const fileOf = (url: string, texts: Record<number, string>, n: number): Hit[] =>
  Array.from({ length: n }, (_, i) => mk(`${url}-${i + 1}`, url, texts[i + 1] ?? `Page text ${i + 1} about discharge monitoring and reporting.`, Math.floor(i / 3) + 1));

test("a named order is read whole by id, so it is found even when the filtered search returns nothing", async () => {
  const read: string[] = [];
  const r = await searchAll(
    [
      { role: "user", content: "Help me find R3-2024-0001 (NPDES permit for the City of San Luis Obispo)" },
      { role: "assistant", content: "Order R3-2024-0001 is the permit for the Water Resource Recovery Facility." },
      { role: "user", content: "Tell me what changed between this NPDES permit and the previous permit" },
    ],
    {
      corpus,
      rewrite: false,
      // what Upstash did on 11/30/2026: a filter matching one file's passages came back empty
      vectorSearch: async (_qs, _k, o) => (o?.filter ? [] : [mk("noise", `${WB}/centralvalley/x.pdf`, "unrelated wastewater order")]),
      docFetch: async (url) => {
        read.push(url);
        if (url === CURRENT)
          return fileOf(
            CURRENT,
            {
              1: "ORDER R3-2024-0001 NPDES NO. CA0049224 WASTE DISCHARGE REQUIREMENTS FOR THE CITY OF SAN LUIS OBISPO WATER RESOURCE RECOVERY FACILITY",
              40: "IT IS HEREBY ORDERED that this Order supersedes Order R3 - 2014 - 0033 , except for enforcement purposes",
              52: "Table 4. Effluent Limitations. Ammonia average monthly 2.1 mg/L maximum daily 5.3 mg/L",
            },
            112,
          );
        if (url === OLD) return fileOf(OLD, { 1: "ORDER NO. R3-2014-0033 NPDES NO. CA0049224", 30: "Effluent Limitations. Ammonia average monthly 3.0 mg/L maximum daily 7.9 mg/L" }, 134);
        return [];
      },
    },
  );
  assert.deepEqual(read, [CURRENT, OLD], "the current order, then the one it replaced");
  assert.equal(r.docs?.previous?.id, "R3-2014-0033", "found in passage 40, which no search returned");
  const current = r.hits.filter((h) => /From Order R3-2024-0001, the current order/.test(h.chunk.heading ?? "")).map((h) => h.chunk.text);
  const before = r.hits.filter((h) => /the order that R3-2024-0001 replaced/.test(h.chunk.heading ?? "")).map((h) => h.chunk.text);
  assert.match(current[0], /^ORDER R3-2024-0001/, "the order's first passage (who, which permit) comes first");
  assert.ok(current.some((t) => /Ammonia average monthly 2\.1/.test(t)), "the current limits");
  assert.ok(before.some((t) => /Ammonia average monthly 3\.0/.test(t)), "the old limits, to compare");
  assert.equal(r.timings.docRead, 112 + 134);
});

test("the permitted flow and WDID are read from anywhere in the named permit", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    return { text: JSON.stringify({ status: "answered", answer: "About $51,087 [E1].", citations: ["E1"] }) };
  };
  const looked: unknown[] = [];
  await answerQuestion([{ role: "user", content: "What will the annual NPDES permit fee be for our wastewater plant, Order R3-2024-0001?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: async () => [],
    docFetch: async (url) =>
      url === CURRENT
        ? fileOf(
            CURRENT,
            {
              1: "ORDER R3-2024-0001 WASTE DISCHARGE REQUIREMENTS",
              21: "The Discharger shall implement and enforce its approved POTW Pretreatment Program.",
              94: "Table F - 1 . Facility Information WDID 3 400107001 Discharger City of San Luis Obispo",
              111: "lbs/day = pollutant concentration (mg/L) * permitted flow ( 5. 4 MGD) * conversion factor (8.34)",
            },
            112,
          )
        : [],
    invoiceLookup: async (q) => {
      looked.push(q);
      return [];
    },
  });
  assert.match(shown, /\$3,630 \+ \$6,418 × 5\.4 = \$38,287\.20/);
  assert.deepEqual(looked, [{ wdid: "3 400107001" }]);
});

test("the order index lists each order's own file before letters about it", () => {
  const ok = (url: string, chunks: number) => ({ url: `${WB}/${url}`, status: "ok", chunks });
  assert.equal(orderOfFile(`${WB}/centralcoast/board_decisions/adopted_orders/2014/2014_0033_order_tso.pdf`)?.id, "R3-2014-0033");
  assert.equal(orderOfFile(`${WB}/centralvalley/board_decisions/adopted_orders/fresno/r5-2026-0017_wdrs.pdf`)?.id, "R5-2026-0017");
  assert.equal(orderOfFile(`${WB}/board_decisions/adopted_orders/water_quality/2022/wqo_2022-0057-dwq.pdf`)?.id, "WQ 2022-0057-DWQ");
  assert.equal(orderOfFile(`${WB}/centralcoast/water_issues/programs/tmdl/docs/resln_2014_0033.pdf`), undefined, "a bare year-number outside the order folders");
  assert.equal(orderOfFile(`${WB}/drinking_water/pfas/order-dw-2025-0002-ddw-sources.xlsx`), undefined, "a spreadsheet is not the order");
  const index = buildOrderIndex([
    ok("centralcoast/board_decisions/adopted_orders/2014/2014_0033cover_letter.pdf", 4),
    ok("centralcoast/board_decisions/adopted_orders/2014/2014_0033_order_tso.pdf", 134),
    ok("centralvalley/board_decisions/adopted_orders/fresno/r5-2026-0017_mrp.pdf", 34),
    ok("centralvalley/board_decisions/adopted_orders/fresno/r5-2026-0017_wdrs.pdf", 108),
    { url: `${WB}/centralcoast/board_decisions/adopted_orders/2024/r3-2024-0001.pdf`, status: "error", chunks: 0 },
  ]);
  assert.deepEqual(index["R3-2014-0033"][0], ["centralcoast/board_decisions/adopted_orders/2014/2014_0033_order_tso.pdf", 134]);
  assert.equal(index["R3-2024-0001"], undefined, "files that were not stored are left out");
  const o = (id: string) => findOrders(id)[0];
  assert.deepEqual(orderFiles(o("R3-2014-0033"), 2, index).map((f) => f.url.split("/").pop()), ["2014_0033_order_tso.pdf"], "not the cover letter");
  assert.equal(orderFiles(o("R5-2026-0017"), 2, index).length, 2, "the WDRs and the monitoring program");
  // the shipped index knows the San Luis Obispo permits
  assert.match(orderFiles(o("R3-2024-0001"))[0].url, /adopted_orders\/2024\/r3-2024-0001\.pdf$/);
});

test("a wastewater fee question gets the worked estimate and the facility's invoices", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    return { text: JSON.stringify({ status: "answered", answer: "About $51,087 [E1].", citations: ["E1"] }) };
  };
  const looked: unknown[] = [];
  await answerQuestion(
    [{ role: "user", content: "What will the annual NPDES permit fee be for our wastewater plant, Order R3-2024-0001?" }],
    {
      corpus,
      model,
      rewrite: false,
      vectorSearch: async (_qs, _k, o) =>
        o?.filter?.includes("2024-0001")
          ? [
              mk("wdid", CURRENT, "Table F - 1 . Facility Information WDID 3 400107001 Discharger City of San Luis Obispo", 94),
              mk("flow", CURRENT, "lbs/day = pollutant concentration (mg/L) * permitted flow ( 5. 4 MGD) * conversion factor (8.34)", 111),
              mk("pre", CURRENT, "The Discharger shall implement and enforce its approved POTW Pretreatment Program.", 21),
            ]
          : [],
      invoiceLookup: async (q) => {
        looked.push(q);
        return parseInvoiceRows(ROW("26", "WD0323800", "51087", "ANNUAL WDR", "BILLED - UNPAID"));
      },
    },
  );
  assert.match(shown, /FEE ESTIMATE/);
  assert.match(shown, /\$3,630 \+ \$6,418 × 5\.4 = \$38,287\.20/);
  assert.match(shown, /pretreatment program surcharge/);
  assert.deepEqual(looked, [{ wdid: "3 400107001" }], "the WDID printed in the permit");
  assert.match(shown, /INVOICE RECORDS[\s\S]*WD0323800/);
});

test("without a flow, the fee question gets the method and no invoice lookup", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    return { text: JSON.stringify({ status: "clarify", answer: "What is your permitted flow?", citations: [], options: ["I have the order number"] }) };
  };
  await answerQuestion([{ role: "user", content: "What about for wastewater permitting fees?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
    invoiceLookup: async () => {
      throw new Error("should not look up");
    },
  });
  assert.match(shown, /FEE METHOD/);
  assert.doesNotMatch(shown, /FEE ESTIMATE/);
});

test("an invoice number the visitor typed is looked up", async () => {
  let shown = "";
  const model: ModelCall = async (_s, contents) => {
    shown = contents[contents.length - 1].text;
    return { text: JSON.stringify({ status: "answered", answer: "It is the annual fee [E1].", citations: ["E1"] }) };
  };
  await answerQuestion([{ role: "user", content: "We got invoice WD-0213791 and nobody knows what it is for" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
    invoiceLookup: async (q) => (q.invoiceNo === "WD0213791" ? parseInvoiceRows(ROW("22", "WD0213791", "42808", "ANNUAL WDR")) : []),
  });
  assert.match(shown, /INVOICE RECORDS[\s\S]*invoice WD0213791[\s\S]*ANNUAL WDR/);
});

test("program cards: the right fee contact, CIWQS reports, and WWTP reciprocity", () => {
  const ids = (q: string) => matchPrograms([q]).map((p) => p.id);
  const fees = matchPrograms(["What are the wastewater permitting fees for our NPDES permit?"]).find((p) => p.id === "water-quality-fees");
  assert.match(fees!.text, /non-stormwater fees \(wastewater, NPDES[^)]*\) FeeBranch@waterboards\.ca\.gov/);
  assert.match(fees!.text, /stormwater fees SWFees@waterboards\.ca\.gov/);
  assert.ok(ids("What is this invoice for?").includes("water-quality-fees"));
  assert.ok(!ids("How much is my annual water right fee invoice?").includes("water-quality-fees"));
  assert.ok(ids("How many violations did the City of San Luis Obispo WWTP have from 2000-2025?").includes("ciwqs-reports"));
  const ww = matchPrograms(["What is the process for reciprocity for WWTP licensing?"]).find((p) => p.id === "ww-operators");
  assert.match(ww!.text, /Examination Waiver \(formerly known as reciprocity\)/);
});

test("the invoice search and CIWQS reports become links", () => {
  const segs = linkSegments("Use the Storm Water and Wastewater Permit Fee Invoice Information search, then the CIWQS Violation Reports or the Facility At-a-Glance Report.");
  const links = Object.fromEntries(segs.filter((s) => s.href).map((s) => [s.text, s.href]));
  assert.equal(links["Storm Water and Wastewater Permit Fee Invoice Information search"], INVOICE_SEARCH_URL);
  assert.match(links["CIWQS Violation Reports"] ?? "", /PublicVioSummaryReport/);
  assert.match(links["Facility At-a-Glance Report"] ?? "", /facilityAtAGlance/);
});

// keep the type import used
export type _Row = InvoiceRow;

test("an answer that cannot find something always says who to ask", async () => {
  const model: ModelCall = async () => ({
    text: JSON.stringify({ status: "not_found", answer: "I cannot see loan balances. Please contact the Clean Water State Revolving Fund program directly.", citations: [] }),
  });
  const r = await answerQuestion([{ role: "user", content: "Our city has a Clean Water SRF loan. How much do we still owe on it?" }], {
    corpus,
    model,
    rewrite: false,
    vectorSearch: false,
  });
  assert.match(r.answer, /Contact: CleanWaterSRF@waterboards\.ca\.gov, \(916\) 327-9978\./);
  assert.ok(r.sources.some((s) => /grants_loans\/srf/.test(s.url)), "the program page is linked");
  // a reply that already names a contact is left alone
  const named: ModelCall = async () => ({ text: JSON.stringify({ status: "not_found", answer: "Ask CleanWaterSRF@waterboards.ca.gov.", citations: [] }) });
  const r2 = await answerQuestion([{ role: "user", content: "Our city has a Clean Water SRF loan. How much do we still owe on it?" }], { corpus, model: named, rewrite: false, vectorSearch: false });
  assert.equal(r2.answer, "Ask CleanWaterSRF@waterboards.ca.gov.");
});

test("written comments for a Board meeting: the address and that each agenda sets the deadline", () => {
  const cards = matchPrograms(["How do I send the State Water Board a written comment about something on its meeting agenda?"], []);
  const c = cards.find((p) => p.id === "board-meeting-comments");
  assert.ok(c, cards.map((p) => p.id).join(","));
  assert.match(c!.text, /commentletters@waterboards\.ca\.gov/);
  assert.match(c!.text, /deadline is set in each meeting's agenda/);
  assert.ok(!matchPrograms(["How do I comment on a Region 2 board meeting item?"], []).some((p) => p.id === "board-meeting-comments"), "regional boards set their own");
});
