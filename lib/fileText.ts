import { chunkBlocks, chunkPdfPages, findFirstDate, findPdfDate, htmlToBlocks, type Block, type Passage } from "./extract";

/**
 * Text and passages from a file on disk: PDF, Word (.docx), Excel (.xlsx, .xlsm) or a saved page (.html,
 * .shtml). Used to add the Water Boards' server copy (the files behind 96% of site traffic) to the index;
 * the crawler only reads pages and PDFs, so Word forms and spreadsheets were never searchable.
 */

export type FileKind = "pdf" | "doc" | "sheet" | "html";

export interface FileDoc {
  kind: FileKind;
  title: string;
  date?: string;
  passages: Passage[];
}

export function fileKind(path: string): FileKind | undefined {
  const ext = path.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "doc";
  if (ext === "xlsx" || ext === "xlsm") return "sheet";
  if (ext === "html" || ext === "shtml" || ext === "htm") return "html";
  return undefined;
}

/** "drinking-water-regulations-2025.pdf" -> "drinking water regulations 2025" */
export function titleFromPath(path: string): string {
  const name = decodeURIComponent(path.split("/").pop() ?? path).replace(/\.[a-z0-9]+$/i, "");
  return name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

const goodLine = (l: string) => l.length > 8 && l.length < 140 && !/^(page \d|rev\.?|revised|\d)/i.test(l);

/**
 * The crawler's PDF title rule (the first plausible line of page 1), except that a long first line or a
 * notice ("NOTE: This publication is meant to be...") gives way to the file name.
 */
export function pdfTitle(pages: string[], path: string): string {
  const first = (pages[0] ?? "")
    .split("\n")
    .map((l) => l.trim())
    .find(goodLine);
  return first && first.length <= 90 && !/^(note|disclaimer|draft)\b/i.test(first) ? first : titleFromPath(path);
}

/** Word document: mammoth turns it into HTML with real headings, then the page chunker splits it. */
export async function docxToDoc(buf: Buffer, path: string): Promise<FileDoc> {
  const mammoth = await import("mammoth");
  const { value: html } = await mammoth.convertToHtml({ buffer: buf });
  const parsed = htmlToBlocks(`<html><body><main>${html}</main></body></html>`);
  const text = parsed.blocks.map((b) => b.text).join("\n");
  // the first line of a Word file is its title more often than its first heading is
  const firstLine = parsed.blocks.map((b) => b.text.trim()).find(goodLine);
  return { kind: "doc", title: firstLine ?? titleFromPath(path), date: findFirstDate(text), passages: chunkBlocks(parsed.blocks) };
}

type Cell = { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string } | string | number | boolean | Date | null | undefined;

function cellText(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (typeof v !== "object") return String(v).trim();
  if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join("").trim();
  if (v.text !== undefined) return String(v.text).trim();
  if (v.result !== undefined) return cellText(v.result as Cell);
  return "";
}

/**
 * Spreadsheet: each sheet becomes a heading, and each row a line that names its columns
 * ("Water body: Lake Elsinore; Pollutant: Nutrients; ..."), so a passage still makes sense on its own.
 */
/** Tabs that hold codes for a data-entry tool, not information a visitor asks about. */
const TOOL_TAB = /lookup|^codes?$|code list|conversion|drop ?down|list values|validation|^data entry$/i;

export async function sheetToDoc(buf: Buffer, path: string, maxRowsPerSheet = 6000): Promise<FileDoc> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const blocks: Block[] = [];
  for (const ws of wb.worksheets) {
    if ((ws.state && ws.state !== "visible") || TOOL_TAB.test(ws.name.trim())) continue;
    const rows: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      if (rows.length > maxRowsPerSheet) return;
      const vals = (row.values as Cell[]).slice(1).map(cellText);
      if (vals.some(Boolean)) rows.push(vals);
    });
    if (!rows.length) continue;
    // the header is the first row with at least two filled cells
    const h = rows.findIndex((r) => r.filter(Boolean).length >= 2);
    const header = h >= 0 ? rows[h] : [];
    blocks.push({ text: ws.name, level: 2 });
    for (const r of rows.slice(0, Math.max(0, h))) blocks.push({ text: r.filter(Boolean).join(" ") });
    for (const r of rows.slice(h + 1)) {
      const parts = r.map((v, i) => (v ? (header[i] ? `${header[i]}: ${v}` : v) : "")).filter(Boolean);
      if (parts.length) blocks.push({ text: parts.join("; ") });
    }
  }
  const sheetNames = wb.worksheets.map((w) => w.name).join(", ");
  return { kind: "sheet", title: `${titleFromPath(path)} (spreadsheet: ${sheetNames})`.slice(0, 200), passages: chunkBlocks(blocks) };
}

export function htmlFileToDoc(html: string, path: string, boilerplate?: Set<string>): FileDoc {
  const parsed = htmlToBlocks(html);
  const blocks = boilerplate ? parsed.blocks.filter((b) => b.level || !boilerplate.has(b.text)) : parsed.blocks;
  return { kind: "html", title: parsed.title ?? titleFromPath(path), date: parsed.pageLastUpdated, passages: chunkBlocks(blocks) };
}

export function pdfPagesToDoc(pages: string[], path: string): FileDoc {
  return { kind: "pdf", title: pdfTitle(pages, path), date: findPdfDate(pages), passages: chunkPdfPages(pages) };
}
