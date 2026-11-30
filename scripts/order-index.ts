/**
 * Write data/orders.json: each order number in the full-site index and the files that hold it, best first.
 *
 *   npm run order-index
 *
 * The assistant uses it to read a permit the visitor names (R3-2024-0001) straight from the index by id,
 * and the order it replaced, instead of hoping a similarity search finds them. Run it after a crawl or
 * `npm run add-files` (add-files runs it for you).
 */
import fs from "node:fs";
import path from "node:path";
import { readCrawlState } from "../lib/crawlState";
import { buildOrderIndex } from "../lib/documents";

export const ORDER_INDEX_FILE = path.join("data", "orders.json");

export function writeOrderIndex(stateDir?: string, out = ORDER_INDEX_FILE): number | undefined {
  const state = readCrawlState(stateDir);
  if (!state) return undefined;
  const index = buildOrderIndex(Object.values(state.docs));
  // one order per line keeps the diffs readable
  const lines = Object.entries(index).map(([id, files]) => `${JSON.stringify(id)}:${JSON.stringify(files)}`);
  fs.writeFileSync(out, `{\n${lines.join(",\n")}\n}\n`);
  return lines.length;
}

if (process.argv[1] && /order-index/.test(process.argv[1])) {
  const n = writeOrderIndex(process.argv.includes("--state-dir") ? process.argv[process.argv.indexOf("--state-dir") + 1] : undefined);
  if (n === undefined) {
    console.error("[order-index] no crawl state in data/crawl");
    process.exit(1);
  }
  console.log(`[order-index] ${n.toLocaleString()} orders written to ${ORDER_INDEX_FILE}`);
}
