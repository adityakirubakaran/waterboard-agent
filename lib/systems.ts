/**
 * Online systems and pages that answers send people to (CalWATRS, SMARTS, FAAST...). When an answer names one,
 * the chat turns the name into a link to the system itself, so the visitor doesn't have to look for it.
 * Each address was checked on the Water Boards page that links it (November 28, 2026).
 */
export interface SystemLink {
  name: string;
  url: string;
  /** Longer spellings first, so "Financial Assistance Application Submittal Tool (FAAST)" links as one piece. */
  pattern: RegExp;
}

export const SYSTEMS: SystemLink[] = [
  // CalWATRS tools named on the Water Rights Applications page (checked November 29, 2026)
  {
    name: "Search Records & Documents",
    url: "https://calwatrs.waterboards.ca.gov/portal/s/search-information",
    pattern: /Search Records (?:&|and) Documents(?: (?:feature|tool|page))?/i,
  },
  {
    name: "Milestone Summary Report",
    url: "https://calwatrs.waterboards.ca.gov/portal/s/milestone-summary-report",
    pattern: /Milestone Summary Report/i,
  },
  {
    name: "CalWATRS",
    url: "https://calwatrs.waterboards.ca.gov/portal/s",
    pattern: /California Water Accounting, Tracking,? and Reporting System(?: \(CalWATRS\))?(?: portal)?|CalWATRS(?: portal)?/,
  },
  {
    name: "SMARTS",
    url: "https://smarts.waterboards.ca.gov/",
    pattern: /Stormwater Multiple Application and Report Tracking System(?: \(SMARTS\))?|SMARTS/,
  },
  {
    name: "FAAST",
    url: "https://faast.waterboards.ca.gov/",
    pattern: /Financial Assistance Application Submittal Tool(?: \(FAAST\))?|FAAST/,
  },
  {
    name: "GeoTracker",
    url: "https://geotracker.waterboards.ca.gov/",
    pattern: /GeoTracker(?: public portal)?/,
  },
  {
    name: "Cannabis Cultivation Program Portal",
    url: "https://public2.waterboards.ca.gov/SWCGO",
    pattern: /Cannabis (?:Cultivation Program|Regulatory Programs)(?: Application)? Portal/i,
  },
  {
    name: "CalEPA environmental complaint form",
    url: "https://calepa.my.salesforce-sites.com/complaints/Complaint",
    pattern:
      /CalEPA(?:'s|’s)? (?:online )?(?:environmental )?complaint (?:form|system)|CalEPA Environmental Complaint System|Report an Environmental Concern/i,
  },
  {
    name: "Check Application Status",
    url: "https://public.waterboards.ca.gov/dfaAppSTAT/",
    pattern: /Check Application Status(?: tool| page)?/i,
  },
  {
    name: "UST Cleanup Fund Payment Status page",
    url: "https://www.waterboards.ca.gov/water_issues/programs/ustcf/payments_status.html",
    pattern: /(?:UST Cleanup Fund |Underground Storage Tank \(UST\) Cleanup Fund )?Payment Status page/i,
  },
  {
    name: "Contact the Fund",
    url: "https://www.waterboards.ca.gov/water_issues/programs/ustcf/howtocontactus.html",
    pattern: /Contact the Fund(?: page)?/i,
  },
  // Water Quality Fees page and the Data and Databases page (checked November 30, 2026)
  {
    name: "Storm Water and Wastewater Permit Fee Invoice Information",
    url: "https://public3.waterboards.ca.gov/infofees/faces/invoiceSearch.xhtml",
    pattern: /Storm ?Water and Waste ?Water Permit Fee Invoice Information(?: search| page| tool)?|(?:public )?(?:permit )?fee invoice search/i,
  },
  {
    name: "FY 2026-27 Water Quality Fee Schedule",
    url: "https://www.waterboards.ca.gov/resources/fees/stakeholder/docs/2026/fy2627-wq-feeschedule.pdf",
    pattern: /(?:FY |fiscal year )2026-27 Water Quality Fee Schedule/i,
  },
  {
    name: "CIWQS Violation Reports",
    url: "https://ciwqs.waterboards.ca.gov/ciwqs/readOnly/CiwqsReportServlet?inCommand=reset&reportName=PublicVioSummaryReport",
    pattern: /CIWQS (?:public )?Violation Reports?/i,
  },
  {
    name: "CIWQS Facility At-a-Glance Report",
    url: "https://ciwqs.waterboards.ca.gov/ciwqs/readOnly/CiwqsReportServlet?reportName=facilityAtAGlance&inCommand=reset",
    pattern: /(?:CIWQS )?Facility At[- ]a[- ]Glance(?: Report)?/i,
  },
  {
    name: "CIWQS Mandatory Minimum Penalty Report",
    url: "https://ciwqs.waterboards.ca.gov/ciwqs/readOnly/CiwqsReportServlet?inCommand=reset&reportName=MMPReport",
    pattern: /(?:CIWQS )?Mandatory Minimum Penalty Report/i,
  },
  {
    name: "CIWQS Enforcement Reports",
    url: "https://ciwqs.waterboards.ca.gov/ciwqs/readOnly/CiwqsReportServlet?reportName=GeoEnfSummary&inCommand=reset",
    pattern: /CIWQS Enforcement Reports?/i,
  },
  {
    name: "Permit Time Extensions page",
    url: "https://www.waterboards.ca.gov/waterrights/water_issues/programs/petitions/permit_time_extensions.html",
    pattern: /Permit Time Extensions page/i,
  },
  {
    name: "Water Rights FAQs",
    url: "https://www.waterboards.ca.gov/waterrights/board_info/faqs.html",
    pattern: /Water Rights? FAQs?(?: page)?/i,
  },
  {
    name: "Consulting attorneys who work with water rights",
    url: "https://www.waterboards.ca.gov/waterrights/board_info/consulting-attorneys.html",
    pattern: /(?:list of )?consulting attorneys(?: who work with water rights)?/i,
  },
  {
    name: "Administrative Hearings Office",
    url: "https://www.waterboards.ca.gov/water_issues/programs/administrative_hearings_office/",
    pattern: /Administrative Hearings Office(?: \(AHO\))?(?: page)?/,
  },
  {
    name: "Contact Us page",
    url: "https://www.waterboards.ca.gov/about_us/contact_us/",
    pattern: /(?:Water Boards )?Contact Us page/i,
  },
  {
    name: "Regional board map",
    url: "https://www.waterboards.ca.gov/waterboards_map.html",
    pattern: /regional (?:water )?board map|Water Boards map/i,
  },
];

export type Segment = { text: string; href?: string; kind?: "email" | "phone" | "system" };

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(?:1-?)?\(?\d{3}\)?[\s.-]?-?\d{3}-\d{4}/;
// a Water Boards address typed out, like calwatrs.waterboards.ca.gov
const DOMAIN = /\b[a-z0-9-]+\.waterboards\.ca\.gov(?:\/[^\s)"']*[^\s)"'.,;:])?/i;

// one pattern for everything, emails first so "GeoTracker@waterboards.ca.gov" stays an email
const ALL = new RegExp(
  [EMAIL.source, PHONE.source, DOMAIN.source, ...SYSTEMS.map((s) => s.pattern.source)].map((p) => `(${p})`).join("|"),
  "gi",
);

/** Split answer text into plain pieces and links (emails, phone numbers, named systems). */
export function linkSegments(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(ALL)) {
    const i = m.index ?? 0;
    let v = m[0];
    let href: string | undefined;
    let kind: Segment["kind"];
    if (m[1]) {
      v = v.replace(/[.,;:]+$/, "");
      href = `mailto:${v}`;
      kind = "email";
    } else if (m[2]) {
      href = `tel:${v.replace(/[^0-9]/g, "")}`;
      kind = "phone";
    } else if (m[3]) {
      href = `https://${v}`;
      kind = "system";
    } else {
      const s = SYSTEMS.find((_sys, k) => m[k + 4] !== undefined);
      if (!s) continue;
      href = s.url;
      kind = "system";
    }
    if (i > last) out.push({ text: text.slice(last, i) });
    out.push({ text: v, href, kind });
    last = i + v.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
