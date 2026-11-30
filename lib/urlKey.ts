/**
 * A stable key for "is this the same page": https, www host, no trailing slash or index file, no fragment.
 * Passage ids in the full-site index are built from it, so the crawler, add-files and the app's direct
 * reads by id all use this one function. (Kept in its own file so the app can use it without the HTML parser.)
 */
export function urlKey(raw: string): string {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase() === "waterboards.ca.gov" ? "www.waterboards.ca.gov" : u.hostname.toLowerCase();
    const p = u.pathname.replace(/\/index\.(s?html?|php)$/i, "/").replace(/\/+$/, "");
    return `${host}${p.toLowerCase()}${u.search}`;
  } catch {
    return raw;
  }
}

