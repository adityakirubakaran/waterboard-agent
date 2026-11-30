import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { docxToDoc, fileKind, pdfTitle, sheetToDoc, titleFromPath } from "../lib/fileText";
import { siteUrl, walk } from "../scripts/add-files";

// Files from the Water Boards' server copy (Word and Excel were never in the index).
const FIX = path.join(__dirname, "fixtures", "server-files");

test("file types and titles", () => {
  assert.equal(fileKind("a/b.PDF"), "pdf");
  assert.equal(fileKind("a/b.docx"), "doc");
  assert.equal(fileKind("a/b.xlsm"), "sheet");
  assert.equal(fileKind("a/b.shtml"), "html");
  assert.equal(fileKind("a/b.xls"), undefined); // old Excel: not read
  assert.equal(titleFromPath("docs/drinking-water_regulations-2025.pdf"), "drinking water regulations 2025");
  assert.equal(pdfTitle(["Construction Stormwater General Permit\nOrder 2022-0057-DWQ"], "x.pdf"), "Construction Stormwater General Permit");
  assert.equal(pdfTitle(["NOTE: This publication is meant to be an aid to the staff of the Division of Drinking Water"], "lawbook/drinking-water-regulations-2025.pdf"), "drinking water regulations 2025");
});

test("a Word file becomes passages, titled by its first line", async () => {
  const d = await docxToDoc(fs.readFileSync(path.join(FIX, "drinking_water/notices/bwncancellation.docx")), "bwncancellation.docx");
  assert.equal(d.title, "CANCELLATION OF BOIL WATER NOTICE");
  assert.ok(d.passages.length >= 1);
  assert.match(d.passages.map((p) => p.text).join(" "), /boil/i);
});

test("a spreadsheet becomes passages that name each row's columns", async () => {
  const d = await sheetToDoc(fs.readFileSync(path.join(FIX, "labs/table118-003.xlsx")), "table118-003.xlsx");
  assert.match(d.title, /table118 003 \(spreadsheet: Table 118\)/);
  assert.equal(d.passages[0].heading, "Table 118");
  assert.match(d.passages.map((p) => p.text).join("\n"), /Radionucleotides in Hazardous Waste/);
});

test("server files keep their real address on the site", () => {
  assert.equal(siteUrl("drinking_water/a b/c.pdf"), "https://www.waterboards.ca.gov/drinking_water/a%20b/c.pdf");
  assert.deepEqual(walk(FIX), ["drinking_water/notices/bwncancellation.docx", "labs/table118-003.xlsx"]);
});

test("the dry run reads a folder and counts passages without writing anything", () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "addfiles-"));
  const r = spawnSync(process.execPath, ["--import", "tsx", "scripts/add-files.ts", "--dry-run", "--dir", FIX, "--state-dir", stateDir], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    env: { ...process.env, UPSTASH_VECTOR_REST_URL: "", UPSTASH_VECTOR_REST_TOKEN: "" },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dry run: 2 files read/);
  assert.match(r.stdout, /doc: 1 files/);
  assert.match(r.stdout, /sheet: 1 files/);
  assert.deepEqual(fs.readdirSync(stateDir), [], "a dry run writes no crawl state");
});
