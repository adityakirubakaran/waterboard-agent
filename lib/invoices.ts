import type { Hit } from "./retrieval";

/**
 * Live lookup in the Water Boards' public "Storm Water and Wastewater Permit Fee Invoice Information" search
 * (linked from the Water Quality Fees page as "Search for your permit fee invoice status"). It takes a WDID or
 * an invoice number and lists each invoice's fiscal year, date, amount, status, fee type and facility.
 *
 * In the November 30 interview a city wastewater manager said invoices often don't say what they are for.
 * With an invoice number or the facility's WDID, the assistant can now say which facility and fee it is, and
 * show the facility's past annual fees. The page is a public JSF form: open it (session cookie and view
 * state), post the search, then ask the results table for up to 100 rows.
 */
export const INVOICE_SEARCH_URL = "https://public3.waterboards.ca.gov/infofees/faces/invoiceSearch.xhtml";
export const INVOICE_SEARCH_NAME = "Storm Water and Wastewater Permit Fee Invoice Information";

export interface InvoiceRow {
  wdid: string;
  fiscalYear: string;
  invoice: string;
  date: string;
  amount: number;
  paid: number;
  balance: number;
  status: string;
  statusDate: string;
  feeType: string;
  region: string;
  facility: string;
  address: string;
  city: string;
}

type Fetch = typeof fetch;

const viewState = (html: string) =>
  html.match(/name="javax\.faces\.ViewState"[^>]*value="([^"]+)"/)?.[1] ?? html.match(/value="([^"]+)"[^>]*name="javax\.faces\.ViewState"/)?.[1];

function cookiesFrom(res: Response): string {
  const h = res.headers as Headers & { getSetCookie?: () => string[] };
  const list = h.getSetCookie?.() ?? (res.headers.get("set-cookie") ? [res.headers.get("set-cookie") as string] : []);
  return list.map((c) => c.split(";")[0]).join("; ");
}

const cell = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function parseInvoiceRows(html: string): InvoiceRow[] {
  const rows: InvoiceRow[] = [];
  for (const m of html.matchAll(/<tr[^>]*data-ri="\d+"[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => cell(x[1]));
    if (c.length < 14) continue;
    const num = (s: string) => Number(s.replace(/[^0-9.-]/g, "")) || 0;
    rows.push({
      wdid: c[0],
      fiscalYear: c[1],
      invoice: c[2],
      date: c[3],
      amount: num(c[4]),
      paid: num(c[5]),
      balance: num(c[6]),
      status: c[7],
      statusDate: c[8],
      feeType: c[9],
      region: c[10],
      facility: c[11],
      address: c[12],
      city: c[13],
    });
  }
  return rows;
}

/** Search by WDID ("3 400107001") or invoice number ("WD0213791"). Undefined if the site could not be reached. */
export async function lookupInvoices(
  q: { wdid?: string; invoiceNo?: string },
  opts: { fetch?: Fetch; timeoutMs?: number } = {},
): Promise<InvoiceRow[] | undefined> {
  const f = opts.fetch ?? fetch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 7000);
  try {
    const open = await f(INVOICE_SEARCH_URL, { signal: ctl.signal, headers: { "user-agent": "Mozilla/5.0 (Water Boards assistant prototype)" } });
    const cookie = cookiesFrom(open);
    const vs1 = viewState(await open.text());
    if (!vs1) return undefined;
    const form: Record<string, string> = {
      infofeesForm: "infofeesForm",
      "infofeesForm:region_focus": "",
      "infofeesForm:region_input": "",
      "infofeesForm:wdid": q.wdid ?? "",
      "infofeesForm:invoiceNo": q.invoiceNo ?? "",
      "infofeesForm:facilityName": "",
      "infofeesForm:facilityAddress": "",
    };
    const headers = { "content-type": "application/x-www-form-urlencoded", cookie, "user-agent": "Mozilla/5.0 (Water Boards assistant prototype)" };
    const searched = await f(INVOICE_SEARCH_URL, {
      method: "POST",
      signal: ctl.signal,
      headers,
      body: new URLSearchParams({ ...form, "infofeesForm:searchButton": "", "javax.faces.ViewState": vs1 }),
    });
    const page = await searched.text();
    const vs2 = viewState(page) ?? vs1;
    const firstPage = parseInvoiceRows(page);
    // the results table shows 20 rows a page; ask it for up to 100
    const all = await f(INVOICE_SEARCH_URL, {
      method: "POST",
      signal: ctl.signal,
      headers: { ...headers, "Faces-Request": "partial/ajax" },
      body: new URLSearchParams({
        ...form,
        "javax.faces.partial.ajax": "true",
        "javax.faces.source": "infofeesForm:feesInfo",
        "javax.faces.partial.execute": "infofeesForm:feesInfo",
        "javax.faces.partial.render": "infofeesForm:feesInfo",
        "infofeesForm:feesInfo": "infofeesForm:feesInfo",
        "infofeesForm:feesInfo_pagination": "true",
        "infofeesForm:feesInfo_first": "0",
        "infofeesForm:feesInfo_rows": "100",
        "infofeesForm:feesInfo_encodeFeature": "true",
        "javax.faces.ViewState": vs2,
      }),
    })
      .then((r) => r.text())
      .then(parseInvoiceRows)
      .catch(() => [] as InvoiceRow[]);
    return all.length >= firstPage.length ? all : firstPage;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/** The rows as an excerpt the model can cite: latest annual fees first, then other invoices. */
export function invoiceHit(rows: InvoiceRow[], asked: string, today: string): Hit {
  const byYear = (a: InvoiceRow, b: InvoiceRow) => Number(b.fiscalYear) - Number(a.fiscalYear) || b.invoice.localeCompare(a.invoice);
  const annual = rows.filter((r) => /annual/i.test(r.feeType)).sort(byYear);
  const other = rows.filter((r) => !/annual/i.test(r.feeType)).sort(byYear);
  const line = (r: InvoiceRow) =>
    `fiscal year ${r.fiscalYear} | invoice ${r.invoice} dated ${r.date} | ${usd(r.amount)} | ${r.feeType} | ${r.status}${r.balance ? `, balance due ${usd(r.balance)}` : ""}`;
  const first = rows[0];
  const text = [
    `Live lookup on ${today} in the ${INVOICE_SEARCH_NAME} search for ${asked}: ${rows.length} invoice${rows.length === 1 ? "" : "s"}.`,
    first ? `Facility: ${first.facility}, ${first.address}, ${first.city} (WDID ${first.wdid}, Region ${first.region}).` : "",
    annual.length ? `Annual permit fee invoices, newest first:\n${annual.slice(0, 8).map(line).join("\n")}` : "",
    other.length ? `Other invoices (for example fines and penalties), newest first:\n${other.slice(0, 8).map(line).join("\n")}` : "",
    "The fiscal year column is shown as the search shows it (two digits).",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    score: 0,
    chunk: {
      id: `invoices-${asked}`,
      sourceId: "invoice-lookup",
      url: INVOICE_SEARCH_URL,
      title: INVOICE_SEARCH_NAME,
      section: "Fee invoices",
      format: "html",
      heading: "INVOICE RECORDS looked up live in the Water Boards' public invoice search",
      text,
      date: today,
    },
  };
}
