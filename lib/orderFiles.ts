import index from "../data/orders.json";
import { fileScore, type OrderFile, type OrderRef } from "./documents";

/** Order number -> its files in the full-site index (written by `npm run order-index`). */
const ORDERS = index as unknown as Record<string, OrderFile[]>;
const SITE = "https://www.waterboards.ca.gov/";

/**
 * The files to read for an order: the order itself, plus a second file when it is part of the same order
 * (Central Valley orders are split into the WDRs and the monitoring and reporting program), not a cover
 * letter or notice about it.
 */
export function orderFiles(o: OrderRef, max = 2, orders: Record<string, OrderFile[]> = ORDERS): { url: string; passages: number }[] {
  const files = orders[o.id] ?? [];
  return files
    .filter((f, i) => i === 0 || fileScore(f[0], o) >= 4)
    .slice(0, max)
    .map(([path, passages]) => ({ url: SITE + path, passages }));
}
