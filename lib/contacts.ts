import type { Hit } from "./retrieval";

/**
 * Who handles what, from the State Water Board's Contact Us page (checked on the live page 12/7/2026).
 *
 * In the December 7 interview a researcher who has worked with the Water Boards for more than ten years said
 * she still doesn't understand how they are organized: finding the right division, office and email for a
 * task is hard, because the site lists emails for many branches and sub-branches but rarely says which one
 * handles what. The Contact Us page does map tasks to offices; this is that map, so a "who do I contact"
 * question gets the office, its email and phone, and the page that lists them.
 */
export const CONTACT_US_URL = "https://www.waterboards.ca.gov/about_us/contact_us/";
export const CONTACTS_CHECKED = "December 7, 2026";
const WB = "https://www.waterboards.ca.gov";

export interface ContactEntry {
  id: string;
  /** the task, as the Contact Us page words it */
  task: string;
  office: string;
  email?: string;
  phone?: string;
  url?: string;
  match: RegExp;
}

export const CONTACTS: ContactEntry[] = [
  {
    id: "board-meetings",
    task: "Board meeting information and public comment instructions (the comments themselves are emailed to commentletters@waterboards.ca.gov by the deadline in each meeting's agenda)",
    office: "Clerk to the Board",
    email: "Board.Clerk@waterboards.ca.gov",
    phone: "(916) 341-5600",
    url: `${WB}/board_info/remote_meeting/`,
    match: /\bboard meeting|\bclerk\b|\bagenda\b|\bpublic comment|\bcomment (letter|period)|\btestify|\bspeak at\b/i,
  },
  {
    id: "regional-boards",
    task: "Finding your regional water board's contacts",
    office: "Regional Water Quality Control Boards (nine regions)",
    url: `${WB}/about_us/contact_us/rwqcbs_directory.html`,
    match: /\bregional (water )?board|\bregion(al)? office|\bwhich region|\bmy region\b|\blocal (water )?board/i,
  },
  {
    id: "dw-operators",
    task: "Drinking water operator certification exams and renewals",
    office: "Drinking Water Operator Certification Program",
    email: "Dwopcertprogram@waterboards.ca.gov",
    phone: "(916) 449-5611",
    url: `${WB}/drinking_water/certlic/occupations/DWopcert.html`,
    match: /\b(drinking water|treatment|distribution)\b.*\boperator|\boperator\b.*\b(drinking water|treatment|distribution)\b|\b[TD][1-5]\b/i,
  },
  {
    id: "ww-operators",
    task: "Wastewater treatment plant operator certification",
    office: "Wastewater Operator Certification Program",
    email: "Wwopcertprogram@waterboards.ca.gov",
    phone: "(916) 341-5819",
    url: `${WB}/water_issues/programs/operator_certification/operator_certification.html`,
    match: /\bwastewater\b.*\boperator|\boperator\b.*\bwastewater|\bwwtp operator/i,
  },
  {
    id: "complaints",
    task: "Reporting an environmental problem (air, water, hazardous or solid waste, pesticide use)",
    office: "CalEPA Environmental Complaint System",
    email: "Complaints@calepa.ca.gov",
    url: "https://calepa.ca.gov/enforcement/complaints/",
    match: /\bcomplain|\breport (a |an )?(spill|pollution|violation|dumping|problem)|\bpollut|\bdumping|\bspill/i,
  },
  {
    id: "shutoff",
    task: "Reporting an inappropriate water shutoff",
    office: "Water Shutoff line",
    phone: "(916) 449-5577",
    url: "https://watershut-off.covid19.ca.gov/",
    match: /\bshut ?off|\bdisconnect(ed|ion)?\b.*\bwater|\bwater\b.*\b(shut|cut) off/i,
  },
  {
    id: "water-waste",
    task: "Complaints about water being wasted",
    office: "Water waste line",
    phone: "(916) 341-5300",
    match: /\bwast(e|ing|ed) water|\bwater (is being )?wast/i,
  },
  {
    id: "public-records",
    task: "Requesting a public record",
    office: "Public Records Center",
    url: `${WB}/resources/public_records/`,
    match: /\bpublic records?\b|\brecords? request|\bpra request|\bfoia\b/i,
  },
  {
    id: "stormwater-permits",
    task: "Industrial and construction stormwater permitting (NOI, NEC, NONA) and reporting a stormwater violation",
    office: "Stormwater Permitting",
    email: "stormwater@waterboards.ca.gov",
    phone: "(916) 341-5536",
    match: /\bstorm ?water\b|\bnotice of intent\b|\bnon-?exposure|\bsmarts\b/i,
  },
  {
    id: "labs-home",
    task: "Finding a laboratory to test water from your home",
    office: "Environmental Laboratory Accreditation Program (ELAP)",
    email: "elapca@waterboards.ca.gov",
    phone: "(916) 323-3431",
    url: `${WB}/drinking_water/certlic/labs/`,
    match: /\blab(s|oratory|oratories)?\b|\btest(ing)? (my |the |our )?(well|water|tap)|\belap\b/i,
  },
  {
    id: "labs-accreditation",
    task: "Laboratory accreditation for environmental monitoring",
    office: "Environmental Laboratory Accreditation Program (ELAP), technical",
    email: "elapca_technical@waterboards.ca.gov",
    url: `${WB}/drinking_water/certlic/labs/`,
    match: /\baccredit/i,
  },
  {
    id: "water-rights",
    task: "Water rights applications, permits, licensing, and whether a property has a water right",
    office: "Division of Water Rights",
    email: "dwr@waterboards.ca.gov",
    phone: "(916) 341-5300",
    url: `${WB}/waterrights/publications_forms/forms/`,
    match: /\bwater rights?\b|\bdivert|\bdiversion\b|\briparian\b|\bappropriat/i,
  },
  {
    id: "water-quality",
    task: "Water quality permits, applications, general orders and program information",
    office: "Division of Water Quality",
    url: `${WB}/water_issues/programs/water_quality/`,
    match: /\bwater quality (permit|program|order)|\bgeneral order|\bwaste discharge|\bnpdes\b|\bwdr\b/i,
  },
  {
    id: "fees-drinking-water",
    task: "Drinking water fees and billing",
    office: "Drinking Water fees",
    email: "DAS-DrinkingWaterFees@waterboards.ca.gov",
    phone: "(916) 341-5082",
    url: `${WB}/resources/fees/`,
    match: /\bdrinking water\b.*\b(fee|bill|invoice|payment)|\b(fee|bill|invoice)\w*\b.*\bdrinking water\b/i,
  },
  {
    id: "fees-water-quality",
    task: "Water quality fees and billing",
    office: "Water Quality fees (Fee Branch)",
    email: "FeeBranch@waterboards.ca.gov",
    phone: "(916) 341-5247",
    url: `${WB}/resources/fees/`,
    match: /\b(npdes|wastewater|wdr|permit|water quality)\b.*\b(fee|bill|invoice)|\b(fee|bill|invoice)\w*\b.*\b(npdes|wastewater|wdr|water quality)\b/i,
  },
  {
    id: "fees-site-cleanup",
    task: "Site Cleanup Program fees and billing",
    office: "Site Cleanup Program",
    email: "SiteCleanup@waterboards.ca.gov",
    phone: "(916) 341-5643",
    url: `${WB}/resources/fees/`,
    match: /\bsite cleanup\b/i,
  },
  {
    id: "fees-water-rights",
    task: "Water rights fees and billing",
    office: "Water Rights fees",
    email: "WaterRightsFees@waterboards.ca.gov",
    phone: "(916) 341-5659",
    url: `${WB}/resources/fees/`,
    match: /\bwater rights?\b.*\b(fee|bill|invoice)|\b(fee|bill|invoice)\w*\b.*\bwater rights?\b/i,
  },
  {
    id: "payments-from",
    task: "Payments from the Water Boards (payment status, warrant reissue, late payment penalties, 1099s)",
    office: "Division of Administrative Services, Payments Unit",
    email: "DASPaymentsUnit@waterboards.ca.gov",
    phone: "(916) 341-5000",
    match: /\b(payment|reimbursement|check|warrant) (status|from)|\b1099\b|\bpaid (me|us)\b|\bwaiting (on|for) (a |my |our )?payment/i,
  },
  {
    id: "financial-assistance",
    task: "Financial assistance (grants and loans) and Technical Assistance funding",
    office: "Division of Financial Assistance",
    email: "DFA-TARequest@waterboards.ca.gov",
    phone: "(916) 327-9978",
    url: `${WB}/water_issues/programs/grants_loans/`,
    match: /\bgrants?\b|\bloans?\b|\bfunding\b|\bfinancial assistance\b|\btechnical assistance\b|\bsrf\b/i,
  },
  {
    id: "treatment-devices",
    task: "Residential water treatment devices: finding one, registering one, registration status",
    office: "Division of Drinking Water, Residential Water Treatment Devices",
    email: "WTDevices@waterboards.ca.gov",
    phone: "(916) 323-0372",
    url: `${WB}/drinking_water/certlic/device/watertreatmentdevices.html`,
    match: /\btreatment devices?\b|\bwater filter|\bfilters? for (my|the) (home|house)/i,
  },
  {
    id: "ddw-district",
    task: "Drinking water quality concerns, or reaching your local District Engineer",
    office: "Division of Drinking Water (DDW) District Offices",
    url: `${WB}/drinking_water/programs/documents/ddwem/DDWdistrictofficesmap.pdf`,
    match: /\bdistrict (office|engineer)|\bdrinking water (quality|problem|concern)|\bwater system\b.*\b(problem|concern|issue)/i,
  },
  {
    id: "language",
    task: "Translation or interpretation services (free, any language)",
    office: "Language Access",
    url: `${WB}/about_us/public_participation/language-access.html`,
    match: /\btranslat|\binterpret|\bspanish|\blanguage/i,
  },
  {
    id: "press",
    task: "Media inquiries",
    office: "Office of Public Affairs",
    email: "opa@waterboards.ca.gov",
    phone: "(916) 341-7365",
    url: `${WB}/press_room/`,
    match: /\bpress\b|\bmedia\b|\breporter|\bjournalist/i,
  },
  {
    id: "website",
    task: "Questions about the website",
    office: "Webmaster",
    email: "websupport@waterboards.ca.gov",
    match: /\bwebsite\b|\bbroken link|\bpage (is )?(missing|down)/i,
  },
];

/** "For all other questions, find the ombudsperson for your region" (Contact Us page). */
export const OMBUDSPERSONS = { office: "Ombudspersons (one per region)", url: `${WB}/resources/help.html#ombudsman_list` };

/** A question about who to contact, which office or division handles something, or how to reach someone. */
export const CONTACT_QUESTION =
  /\b(who|which)\b[^.?]*\b(contact|office|division|branch|unit|department|person|staff|call|email|reach|handles?|in charge|responsible)\b|\bcontact (info|information|for|someone)|\bhow (do|can) i (reach|contact|get in touch)|\bwho (do|should|can) i (call|email|talk|speak|ask|write)|\b(email|phone number) for\b/i;

export function matchContacts(text: string, max = 4): ContactEntry[] {
  return CONTACTS.filter((c) => c.match.test(text)).slice(0, max);
}

const line = (c: ContactEntry) =>
  `- ${c.task}: ${c.office}${c.email ? `, ${c.email}` : ""}${c.phone ? `, ${c.phone}` : ""}${c.url ? ` (page: ${c.url})` : ""}.`;

/** The directory excerpt: the matched offices, or the regional directory and ombudspersons when none matched. */
export function contactHit(question: string): Hit {
  const found = matchContacts(question);
  const fallback = [CONTACTS.find((c) => c.id === "regional-boards")!];
  const lines = [
    `CONTACT DIRECTORY (from the State Water Board's Contact Us page, which maps tasks to offices; checked ${CONTACTS_CHECKED}):`,
    ...(found.length ? found : fallback).map(line),
    `- Anything else: ${OMBUDSPERSONS.office} (page: ${OMBUDSPERSONS.url}).`,
  ];
  return {
    score: 0,
    chunk: {
      id: "contact-directory",
      sourceId: "contact-directory",
      url: CONTACT_US_URL,
      title: "Contact Us (who handles what)",
      section: "Contacts",
      format: "html",
      heading: "Offices, emails and phone numbers by task",
      text: lines.join("\n"),
      date: CONTACTS_CHECKED,
    },
  };
}
