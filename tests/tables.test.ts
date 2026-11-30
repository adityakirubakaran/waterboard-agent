import assert from "node:assert/strict";
import { test } from "node:test";
import { officialTermsQuery } from "../lib/queryTerms";
import { rankWithin, type Hit } from "../lib/retrieval";
import { tableRowsOnTopic, tableWords } from "../lib/tables";
import { crawlerCouldNotRead, olderCopies } from "../scripts/add-files";

// Spreadsheet rows from the Water Boards' server copy, and the searches they crowded out (11/30/2026).

const WB = "https://www.waterboards.ca.gov";
const PFAS = (date: string) => `${WB}/drinking_water/certlic/drinkingwater/pfas_ddw_general_order/docs/order-dw-2025-0002-ddw-sources-${date}-update.xlsx`;
const WELLS = `${WB}/drinking_water/certlic/drinkingwater/docs/2025/well-testing-program-directory.xlsx`;
const LIST303D = `${WB}/water_issues/programs/tmdl/2025_2026state_ir_reports/appendix-a-2026-303d-list.xlsx`;
const ELAP = `${WB}/drinking_water/certlic/labs/about_elap.html`;
const hit = (url: string, text: string, title = "x"): Hit => ({ score: 1, chunk: { id: url + text, sourceId: url, url, title, section: "", format: "html", text } });

test("a table's subject comes from its file, folder and sheet names", () => {
  assert.deepEqual(tableWords(LIST303D, "appendix a 2026 303d list (spreadsheet: Key, 2026 303d List)").includes("303d"), true);
  assert.ok(tableWords(WELLS).includes("well") && tableWords(WELLS).includes("testing"));
  assert.ok(tableWords(`${WB}/drinking_water/certlic/occupations/documents/treat-oper-a-l.xlsx`).includes("operator"), "abbreviations spelled out");
  assert.ok(tableWords(PFAS("20260611")).includes("pfas"), "the folder name counts");
});

test("rows of a table the visitor did not ask about, or of an older monthly copy, move behind the rest", () => {
  const hits = [
    hit(PFAS("20260212"), "County: FRESNO; Regulating Agency: DISTRICT 23 - FRESNO; Water System Name: ..."),
    hit(PFAS("20260611"), "County: FRESNO; Regulating Agency: DISTRICT 12 - VISALIA; ..."),
    hit(WELLS, "Select County: Fresno; Project/Program Title: Self Help Enterprises; Project Type: Domestic Well Water Testing"),
    hit(ELAP, "ELAP provides evaluation and accreditation of environmental testing laboratories"),
  ];
  const lab = tableRowsOnTopic(hits, "I need a certified lab for well water testing in Fresno County");
  assert.deepEqual(lab.hits.slice(0, 2).map((h) => h.chunk.url), [WELLS, ELAP]);
  assert.equal(lab.dropped, 2);
  const pfas = tableRowsOnTopic(hits, "Which Fresno water sources must sample for PFAS under the DDW order?");
  assert.equal(pfas.hits[0].chunk.url, PFAS("20260611"), "the newest copy");
  assert.ok(pfas.hits.findIndex((h) => h.chunk.url === PFAS("20260212")) > pfas.hits.findIndex((h) => h.chunk.url === ELAP), "the older copy moved down");
  const listed = tableRowsOnTopic([hit(LIST303D, "Water Body: Lake Elsinore; Pollutant: DDT"), hit(ELAP, "x")], "Is Lake Elsinore on the 2026 303(d) list?");
  assert.equal(listed.hits[0].chunk.url, LIST303D);
  assert.equal(listed.dropped, 0);
});

test("add-files keeps the newest monthly copy and redoes Word and Excel files the crawler could not read", () => {
  const rels = [
    "drinking_water/pfas/order-dw-2025-0002-ddw-sources-20260112-update.xlsx",
    "drinking_water/pfas/order-dw-2025-0002-ddw-sources-20260611-update.xlsx",
    "drinking_water/pfas/order-dw-2025-0002-ddw-supplement-20260611-update.xlsx",
    "board_info/agendas/2026/agenda-20260115.pdf",
    "board_info/agendas/2026/agenda-20260215.pdf",
  ];
  assert.deepEqual([...olderCopies(rels)], [rels[0]], "only spreadsheets; dated PDFs are different documents");
  const url = `${WB}/drinking_water/certlic/labs/tables/table101-002.xlsx`;
  assert.equal(crawlerCouldNotRead("sheet", { url, title: url }), true);
  assert.equal(crawlerCouldNotRead("sheet", { url, title: "table101 002 (spreadsheet: Table 101)" }), false);
  assert.equal(crawlerCouldNotRead("pdf", { url, title: url }), false);
});

test("testing water or a well is not an operator exam", () => {
  const q = officialTermsQuery("I need a certified lab for well water testing in Fresno County") ?? "";
  assert.doesNotMatch(q, /examination/);
  assert.match(q, /domestic program directory/);
  assert.match(q, /ELAP accredited laboratory/);
  assert.match(officialTermsQuery("When is the next D2 test?") ?? "", /examination/);
});

test("the best passages of one file for each query, without repeats", () => {
  const file = ["Discharge prohibitions", "Effluent limitations: ammonia average monthly 2.1 mg/L", "this Order supersedes Order R3-2014-0033", "Receiving water limitations"].map((t) =>
    hit("f.pdf", t),
  );
  const r = rankWithin(file, ["supersedes previous order", "ammonia effluent limitations"], 1);
  assert.deepEqual(r.map((h) => h.chunk.text), [file[2].chunk.text, file[1].chunk.text]);
  assert.deepEqual(rankWithin([], ["x"], 3), []);
});
