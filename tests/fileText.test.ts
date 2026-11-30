import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { docxToDoc, fileKind, headerRow, pdfTitle, sheetToDoc, titleFromPath } from "../lib/fileText";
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

test("a banner merged across the top is not taken for the header row", async () => {
  // the shape of the well testing program directory: a merged banner, a row of steps, then the header
  const banner = "This table includes information on all domestic well testing programs in California.";
  assert.equal(headerRow([["START HERE", banner, banner, banner], ["Step 1: Select your county", "Step 2: Check the service area"], ["Select County", "Project Service Area", "Project/Program Title", "Contact Information"], ["Fresno", "Fresno County", "Self Help Enterprises", "559-802-1289"]]), 2);
  assert.equal(headerRow([["County", "Water System Name", "Source Name"], ["ALAMEDA", "NORRIS CANYON", "UPPER SPRING"]]), 0);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Well Testing Program Directory");
  ws.addRow(["START HERE", banner]);
  ws.mergeCells("B1:D1");
  ws.addRow(["Select County", "Project/Program Title", { richText: [{ text: "Replacement Water\nOffered? *Note, most programs only offer it if a contaminant is found." }] }, "Program Link"]);
  ws.addRow(["Fresno", "Kings Water Alliance", "Yes", { text: "Free Well Testing", hyperlink: "https://kingswateralliance.org/free-well-testing/" }]);
  const d = await sheetToDoc(Buffer.from(await wb.xlsx.writeBuffer()), "well-testing-program-directory.xlsx");
  const text = d.passages.map((p) => p.text).join("\n");
  assert.equal(text.split(banner).length - 1, 1, "the banner once, not once per merged cell or row");
  assert.match(text, /Select County: Fresno; Project\/Program Title: Kings Water Alliance; Replacement Water Offered\?: Yes; Program Link: Free Well Testing \(https:\/\/kingswateralliance\.org\/free-well-testing\/\)/);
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
