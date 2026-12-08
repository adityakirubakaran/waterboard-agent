import type { Hit } from "./retrieval";

/**
 * Program directory: for the programs visitors ask about most, where to apply or file and who to contact.
 * In the conversation tests, most critical misses named the right program but left out where to apply
 * (FAAST, SMARTS, CalWATRS), so these short cards ride along with the search results whenever a question
 * touches the program. Each line was checked word for word on the program's page (CHECKED below); the
 * model cites a card like any other excerpt, and the citation links to that page.
 *
 * Keep cards to where-to-apply and contacts, plus what decides the answer when the page says so (where a
 * project is, how big it is). Fees, deadlines and rules come from the pages themselves.
 */

export const CHECKED = "November 28, 2026";

export interface ProgramCard {
  id: string;
  name: string;
  url: string; // the program page the card was checked against (what a citation links to)
  /** Matched against the visitor's words (all turns). */
  match: RegExp[];
  /** Not matched when the visitor's words also match this (a "treatment plant operator" asking about wastewater). */
  unless?: RegExp;
  /** A search result from a page under one of these paths also brings the card along. */
  paths: string[];
  /** Where the program's own search looks (default: paths), when the answer often sits in a shared file. */
  searchPaths?: string[];
  text: string;
  /** When the card was checked on the live page, if later than CHECKED. */
  checked?: string;
}

const WB = "https://www.waterboards.ca.gov";

export const PROGRAMS: ProgramCard[] = [
  {
    id: "construction-stormwater",
    name: "Construction Stormwater General Permit",
    url: `${WB}/water_issues/programs/stormwater/construction.html`,
    match: [/\b(grad(e|ing)|construct\w*|build\w*|contractor|acres?|lot)\b.*\bstorm ?water\b|\bstorm ?water\b.*\b(grad(e|ing)|construct\w*|build\w*|contractor|acres?|lot)\b/i],
    paths: ["/water_issues/programs/stormwater/construction"],
    text:
      "Construction sites that disturb one or more acres of soil (or less than one acre if part of a larger plan that disturbs one or more acres) need coverage under the Construction Stormwater General Permit. " +
      "Where to apply: SMARTS, the Water Boards' online stormwater system (Visit SMARTS on the Construction Stormwater page). " +
      "Contact: stormwater@waterboards.ca.gov, toll free 1-(866)-563-3107. Projects in the Lake Tahoe Basin use the Lahontan Regional Board's own permit instead of the statewide permit.",
  },
  {
    id: "industrial-stormwater",
    name: "Industrial Stormwater General Permit",
    url: `${WB}/water_issues/programs/stormwater/industrial.html`,
    match: [/\b(factory|manufactur\w*|industrial|facility|plant|warehouse|business|shop|yard)\b.*\bstorm ?water\b|\bstorm ?water\b.*\b(factory|manufactur\w*|industrial|facility|business|shop|yard)\b/i],
    paths: ["/water_issues/programs/stormwater/industrial", "/water_issues/programs/stormwater/igp"],
    text:
      "Industrial facilities in covered categories (checked by the facility's Standard Industrial Classification (SIC) code) need coverage under the Industrial General Permit. " +
      "Where to apply: SMARTS, the Water Boards' online stormwater system. " +
      "Contact: stormwater@waterboards.ca.gov, toll free 1-(866)-563-3107.",
  },
  {
    id: "cannabis",
    name: "Cannabis Cultivation General Order (water quality)",
    url: `${WB}/water_issues/programs/cannabis/cannabis_water_quality.html`,
    match: [/\bcannabis\b|\bmarijuana\b/i],
    paths: ["/water_issues/programs/cannabis/"],
    text:
      "Cannabis cultivators enroll under the Cannabis Cultivation General Order through the Cannabis Cultivation Program Portal, and the State Water Board then issues a Notice of Applicability. " +
      "Contact: DWQ.cannabis@waterboards.ca.gov.",
  },
  {
    id: "clean-water-srf",
    name: "Clean Water State Revolving Fund (CWSRF)",
    url: `${WB}/water_issues/programs/grants_loans/srf/`,
    match: [/\bfaast\b/i, /\bclean water (state revolving|srf)\b|\bcwsrf\b|\b(sewer|sewage|wastewater)\b.*\b(fund\w*|loan|grant|money|financ\w*)\b|\b(fund\w*|loan|grant|money|financ\w*)\b.*\b(sewer|sewage|wastewater)\b/i],
    paths: ["/water_issues/programs/grants_loans/srf/"],
    text:
      "Where to apply: FAAST, the Financial Assistance Application Submittal Tool (Submit Application on the Clean Water SRF page). " +
      "Applicants can follow an application with the Check Application Status tool on the same page; forms are under View Forms & Guidance. " +
      "A construction (or implementation) financing application has four packages, listed on the CWSRF Forms and Instructions page: the General Information Package, Technical Package, Environmental Package and Financial Security Package, plus the required Potential CWSRF Flags Worksheet; the Final Budget Approval Package is submitted after bid opening. " +
      "Contact: CleanWaterSRF@waterboards.ca.gov, (916) 327-9978.",
    checked: "November 30, 2026",
  },
  {
    id: "drinking-water-srf",
    name: "Drinking Water State Revolving Fund (DWSRF)",
    url: `${WB}/drinking_water/services/funding/SRF.html`,
    match: [/\bfaast\b/i, /\bdrinking water (state revolving|srf)\b|\bdwsrf\b|\b(well|nitrate|arsenic|treatment|water (system|company|district|department)|lead (pipes?|service lines?))\b.*\b(fund\w*|loan|grant|money|afford|financ\w*)\b|\b(fund\w*|loan|grant|money|afford|financ\w*)\b.*\b(well|nitrate|arsenic|water (system|company)|lead (pipes?|service lines?))\b/i],
    paths: ["/drinking_water/services/funding/"],
    text:
      "Where to apply: FAAST, the Financial Assistance Application Submittal Tool (Submit Application on the Drinking Water SRF page). " +
      "Applicants can follow an application with the Check Application Status tool on the same page. " +
      "Contact: DrinkingWaterSRF@waterboards.ca.gov, voicemail (916) 327-9978; small, disadvantaged communities: DFA-OSWS@waterboards.ca.gov. " +
      "Lead service line inventory and replacement funding goes through the Lead Service Line Funding Program (applications in FAAST; DFA-LSLR@waterboards.ca.gov).",
  },
  {
    id: "schools-funding",
    name: "Drinking Water for Schools and Urgent Drinking Water Needs",
    url: `${WB}/water_issues/programs/grants_loans/schools/`,
    match: [/\bschools?\b.*\b(water|well)\b|\b(dry|failed) well\b/i],
    paths: ["/water_issues/programs/grants_loans/schools/", "/water_issues/programs/grants_loans/urgent_water_needs"],
    text:
      "Public schools facing drinking water emergencies (well failure, emergency repairs) can get Urgent Drinking Water Needs funding; the Drinking Water for Schools program also funds school projects. " +
      "Contact: DFA-CAA@waterboards.ca.gov, (916) 319-9066.",
  },
  {
    id: "water-rights",
    name: "Division of Water Rights and CalWATRS",
    url: `${WB}/waterrights/water_issues/programs/registrations/`,
    match: [/\bwater rights?\b|\bdivert\w*|\bdiversion\b|\bcalwatrs\b|\bewrims\b|\bstock ?pond\b|\b(point of diversion|change petition)\b|\bwater use reports?\b/i],
    paths: ["/waterrights/", "/upward/calwatrs/"],
    text:
      "Water right applications, petitions and annual water use reports are filed online in CalWATRS (calwatrs.waterboards.ca.gov). Small domestic and livestock stockpond uses can be registered through the Registrations program. " +
      "Annual water use reports: the 2026 Annual Water Use Reports are available in CalWATRS now, and the deadline to submit them is January 31, 2027 (CalWATRS page); no PIN is needed to file annual reports. " +
      "Water right records and documents can be looked up with the Search Records & Documents feature in CalWATRS. For a pending application, contact the assigned lead staff listed in the Milestone Summary Report in CalWATRS. " +
      "Contact: Division of Water Rights, dwr@waterboards.ca.gov, (916) 341-5300. CalWATRS login or PIN help: CalWATRS-Help@waterboards.ca.gov, (916) 341-5333.",
    checked: "November 30, 2026",
  },
  {
    id: "water-right-petitions",
    name: "Water Rights Petitions Program (changing a permit or license)",
    url: `${WB}/waterrights/water_issues/programs/petitions/`,
    match: [
      /\b(change|move|modify|raise|increase|add|transfer)\b.*\b(point of diversion|place of use|purpose of use|season|amount|quantity|how much|license|permit)\b/i,
      /\b(change|transfer) petition\b|\bpetition (for|to) change\b/i,
    ],
    unless: /\bregistration\b|\bstorm ?water\b|\bnpdes\b|\bwastewater\b|\boperator\b|\bwdr\b/i,
    paths: ["/waterrights/water_issues/programs/petitions/"],
    text:
      "A petition is needed to change a water right permit, license or pending application (a registration is changed through the Registrations Program instead). Petitions are filed online in CalWATRS (CalWATRS petition filing instructions on the Petitions page). " +
      "What a petition can change: place and purpose of use, due diligence deadlines, point of diversion, public trust terms, CEQA mitigation measures and other conditions. " +
      "What cannot be changed: the source, the quantity of diversion or use, the season of diversion, and the priority date. " +
      "Contact: Division of Water Rights, (916) 341-5300.",
    checked: "November 30, 2026",
  },
  {
    id: "water-right-time-extensions",
    name: "Petitions for Permit Time Extension (water rights)",
    url: `${WB}/waterrights/water_issues/programs/petitions/permit_time_extensions.html`,
    match: [/\btime extensions?\b|\bextension of time\b|\bextend\w* (?:my |our |the )?(?:water right )?permit\b/i],
    paths: ["/waterrights/water_issues/programs/petitions/"],
    text:
      "A Petition for Permit Time Extension is filed in CalWATRS (the Permit Time Extensions page links the CalWATRS petition filing instructions). Questions about filing a petition: Division of Water Rights, (916) 341-5300. " +
      "Where the project is changes the requirements: projects in Marin, Sonoma, and portions of Napa, Mendocino, and Humboldt Counties must also comply with the Policy for Maintaining Instream Flows in Northern California Coastal Streams, which can add requirements such as a hydrologic analysis. " +
      "Project size matters too: for large projects (greater than 200 acre-feet or three cubic feet per second), a hearing must be held if a protest is not resolved.",
    checked: "November 29, 2026",
  },
  {
    id: "pre-1914-riparian",
    name: "Pre-1914, riparian and other claimed water rights",
    url: `${WB}/waterrights/board_info/faqs.html`,
    match: [/\bpre-?\s?1914\b|\briparian\b|\bprescriptive\b|\badjudicat\w*|\bdecree\b/i],
    paths: ["/waterrights/water_issues/programs/diversion_use/"],
    text:
      "Per the Water Rights FAQs, riparian, prescriptive and pre-1914 water rights can only be confirmed by the courts. The Division of Water Rights records a claim filed on a Statement of Water Diversion and Use without verifying that the right exists. " +
      "Questions about what such a right allows are legal questions: the Division's Business Information Contacts page links a list of consulting attorneys who work with water rights (the Division does not recommend or endorse any firm). " +
      "To file a Statement of Water Diversion and Use or a supplemental statement: dwr@waterboards.ca.gov, (916) 341-5300.",
    checked: "November 29, 2026",
  },
  {
    id: "aho",
    name: "Administrative Hearings Office (AHO)",
    url: `${WB}/water_issues/programs/administrative_hearings_office/`,
    match: [
      /\badministrative hearings? office\b|\bAHO\b|\bhearing officers?\b/i,
      /\b(?:water rights?|petitions?|protests?|enforcement|cease and desist|proceedings?)\b.*\bhearings?\b|\bhearings?\b.*\b(?:water rights?|petitions?|protests?|enforcement|proceedings?)\b/i,
    ],
    paths: ["/water_issues/programs/administrative_hearings_office/"],
    text:
      "The Administrative Hearings Office (AHO) is an independent unit of the State Water Board that holds hearings on water right matters. Its page lists current and completed proceedings (water right enforcement, water right licensing and permitting, fully appropriated stream petitions, court references, drinking water permitting), the hearing calendar, and AHO notices, rulings and orders. " +
      "Contact: AdminHrgOffice@waterboards.ca.gov, (916) 341-6940.",
    checked: "November 29, 2026",
  },
  {
    id: "water-rights-fees",
    name: "Water Rights Fees",
    url: `${WB}/resources/fees/water_rights/`,
    match: [
      /\bwater rights?\b.*\b(fee|invoice|bill|cost|pay)\w*|\b(fee|invoice|bill)\w*\b.*\bwater rights?\b/i,
      /\b(stock ?pond|small domestic|small irrigation)\b.*\b(fees?|cost\w*|how much|price)\b|\b(fees?|cost\w*|how much|price)\b.*\b(stock ?pond|small domestic|small irrigation)\b/i,
    ],
    paths: ["/resources/fees/water_rights"],
    // the fees page lists no amounts; they sit in the FY fee schedule summary it links
    searchPaths: ["/resources/fees/water_rights", "/resources/fees/stakeholder/docs/fee-schedule-summary"],
    text:
      "Annual Water Rights Fee invoices are mailed by the California Department of Tax and Fee Administration (CDTFA). " +
      "The current Water Rights Fee Schedule Summary is for fiscal year 2026-2027 (same address as earlier years' summaries: https://www.waterboards.ca.gov/resources/fees/stakeholder/docs/fee-schedule-summary.pdf): " +
      "permit and license annual fee $350 plus $0.1248 per acre-foot over 10 acre-feet; pending application annual fee $750 plus $0.1248 per acre-foot over 10 acre-feet. " +
      "Contact for fee questions: WaterRightsFees@waterboards.ca.gov, (916) 341-5300.",
    checked: "December 7, 2026",
  },
  {
    id: "water-quality-fees",
    name: "Water Quality Fees",
    url: `${WB}/resources/fees/water_quality/`,
    match: [
      /\b(water quality|permit|storm ?water|npdes|discharge|wastewater|wdr)\b.*\b(fee|invoice|bill)\w*|\b(fee|invoice|bill)\w*\b.*\b(water quality|storm ?water|npdes|discharge|wastewater) permit\b/i,
      /\binvoices?\b/i,
    ],
    unless: /\bwater rights?\b/i,
    paths: ["/resources/fees/water_quality"],
    searchPaths: ["/resources/fees/water_quality", "/resources/fees/stakeholder/docs/2026/fy2627-wq-feeschedule"],
    text:
      "Water quality permit fees are set by the FY 2026-27 Water Quality Fee Schedule (California Code of Regulations, title 23, sections 2200-2200.9). " +
      "Look up a stormwater or wastewater permit fee invoice with the Storm Water and Wastewater Permit Fee Invoice Information search: search by region, WDID or invoice number (no dash); it lists each invoice's fiscal year, amount, status, fee type and facility. " +
      "Contact: stormwater fees SWFees@waterboards.ca.gov; non-stormwater fees (wastewater, NPDES and other waste discharge requirements) FeeBranch@waterboards.ca.gov; phone (916) 341-5247.",
    checked: "November 30, 2026",
  },
  {
    id: "ciwqs-reports",
    name: "CIWQS public reports (violations, enforcement, facility records)",
    url: `${WB}/resources/data_databases/`,
    match: [
      /\bciwqs\b|\bciwix\b|\bcwix\b/i,
      /\b(violations?|enforcement (actions?|history)|compliance (history|record)|penalt(y|ies)|inspections?)\b.*\b(facility|plant|wwtp|wrrf|city|permit|discharger|treatment|county)\b|\b(facility|plant|wwtp|city|discharger)\b.*\b(violations?|penalt(y|ies)|inspections?)\b/i,
    ],
    paths: ["/water_issues/programs/ciwqs/", "/resources/data_databases/"],
    text:
      "CIWQS public reports need no login. CIWQS Violation Reports: choose county, regional board or violation type, then program type, violation source, agency type and date range, and drill down to individual violations. " +
      "CIWQS Facility At-a-Glance Report: one facility's owner, violations, inspections and orders on one screen; search by facility name, address, zip code, related party or WDID. " +
      "CIWQS Mandatory Minimum Penalty Report: mandatory minimum penalty violations (Water Code sections 13385(h) and (i) and 13385.1(a)). CIWQS Enforcement Reports: enforcement actions by regional board. " +
      "Contact: CIWQS Help Center, ciwqs@waterboards.ca.gov, (866) 792-4977.",
    checked: "November 30, 2026",
  },
  {
    id: "ust-cleanup",
    name: "Underground Storage Tank (UST) Cleanup Program",
    url: `${WB}/water_issues/programs/ust/`,
    match: [/\b(gas station|fuel|leak\w*|ust|underground (storage )?tanks?|cleanup|low[- ]threat closure)\b/i],
    paths: ["/water_issues/programs/ust/"],
    text:
      "Leaking underground fuel tank cleanups are tracked in GeoTracker. " +
      "Contact: UST Cleanup Program, DWQ-USTCleanup@waterboards.ca.gov; GeoTracker questions: GeoTracker@waterboards.ca.gov.",
  },
  {
    id: "ust-cleanup-fund",
    name: "UST Cleanup Fund",
    url: `${WB}/water_issues/programs/ustcf/`,
    match: [/\bcleanup fund\b|\bustcf\b|\breimburse\w*/i],
    paths: ["/water_issues/programs/ustcf/"],
    text: "The UST Cleanup Fund page links its Payment Status page, GeoTracker claim status reports and its Contact the Fund page.",
  },
  {
    id: "report-pollution",
    name: "Reporting pollution or a spill",
    url: `${WB}/sanfranciscobay/report_problem.html`,
    match: [/\b(report|tell|who do i (call|tell)|complain\w*)\b.*\b(dump\w*|spill\w*|pollut\w*|oil\w*|discharg\w*|storm drain|creek|river)\b|\b(dump\w*|spill\w*|oily|pouring)\b.*\b(storm drain|creek|river|stream|street)\b/i],
    paths: ["/report_problem", "/water_issues/programs/enforcement/"],
    text:
      "To report pollution happening now: call 911 (most cities train first responders to follow up on storm drain pollution) or the State Office of Emergency Services 24/7 spill report line at 800-852-7550. " +
      "You can also file CalEPA's online environmental complaint form (Report an Environmental Concern), which is sent to the right agency.",
  },
  {
    id: "dw-operators",
    name: "Drinking Water Operator Certification",
    url: `${WB}/drinking_water/certlic/occupations/DWopcert.html`,
    match: [/\b(drinking water|treatment|distribution)\b.*\b(operator|certificat\w*|exam|license|renew\w*)\b|\b(t[1-5]|d[1-5])\b/i],
    unless: /\bwastewater\b/i,
    paths: ["/drinking_water/certlic/occupations/"],
    text: "Contact: Drinking Water Operator Certification Program, dwopcertprogram@waterboards.ca.gov, (916) 449-5611.",
  },
  {
    id: "ww-operators",
    name: "Wastewater Operator Certification",
    url: `${WB}/water_issues/programs/operator_certification/operator_certification.html`,
    match: [
      /\bwastewater\b.*\b(operator|certificat\w*|exam|license|licensing|renew\w*)\b|\b(operator|certificat\w*|exam)\b.*\bwastewater\b/i,
      /\bwwtp\b.*\b(operator|certificat\w*|exam|licens\w*|renew\w*|reciprocity)\b|\b(operator|certificat\w*|licens\w*|reciprocity)\b.*\bwwtp\b/i,
    ],
    paths: ["/water_issues/programs/operator_certification/"],
    text:
      "Operators certified in another state, U.S. territory or tribal land apply for an Examination Waiver (formerly known as reciprocity); the program has no formal reciprocity agreements with other states. They submit a certification application and fee and an exam waiver application and fee. " +
      "Contact: Wastewater Operator Certification Program, wwopcertprogram@waterboards.ca.gov, (916) 341-5819.",
    checked: "November 30, 2026",
  },
  {
    // verified on the October 20, 2026 agenda's "Important Information" page (November 30, 2026)
    id: "board-meeting-comments",
    name: "Written comments for State Water Board meetings",
    url: `${WB}/board_info/calendar/`,
    match: [
      /\bcomments?\b.*\b(board|meeting|agenda|hearing)\b|\b(agenda|board meeting|meeting agenda)\b.*\bcomments?\b/i,
    ],
    unless: /\bregional\b|\bregion\s?[1-9]\b|\bwater right|\bpermit application/i,
    paths: ["/board_info/agendas/", "/board_info/calendar/"],
    text:
      "Written comments on a State Water Board meeting item are emailed to the Clerk to the Board at commentletters@waterboards.ca.gov, with the meeting date and item in the subject line. " +
      "The deadline is set in each meeting's agenda (linked from the Board Meeting Calendar), on its Important Information page: unless an item says otherwise, comments must be received by 12:00 noon on the date that agenda gives, and are not accepted after it (for the October 20, 2026 meeting, noon on October 15, 2026).",
    checked: "November 30, 2026",
  },
  {
    // checked on the DWSRF page and the DWSRF Intended Use Plan (IUP) page, December 7, 2026
    id: "dwsrf-iup",
    name: "Drinking Water State Revolving Fund Intended Use Plans",
    url: `${WB}/drinking_water/services/funding/SRF.html`,
    match: [
      /\b(iups?|intended use plans?)\b.*\b(drinking|dwsrf|safe drinking)\b|\b(drinking|dwsrf)\b.*\b(iups?|intended use plans?)\b/i,
      /^(?!.*\b(clean water|cwsrf|wastewater|sewer)\b).*\b(iups?|intended use plans?)\b/i,
    ],
    paths: ["/drinking_water/services/funding/"],
    text:
      "The State Water Board adopts a Drinking Water State Revolving Fund Intended Use Plan (IUP) for each state fiscal year: a draft is posted for public comment first, then the adopted plan. " +
      "Current: the adopted 2026-27 DWSRF IUP, posted 8/18/2026 under Latest Updates on the DWSRF page: https://www.waterboards.ca.gov/drinking_water/services/funding/documents/2026/2026-27-dwsrf-iup.pdf. " +
      "The draft 2026-27 IUP posted 6/23/2026 has the same file name in another folder (https://www.waterboards.ca.gov/drinking_water/services/funding/documents/srf/2026/2026-27-dwsrf-iup.pdf) and was replaced by the adopted plan. " +
      "The 2025-26 plan: https://www.waterboards.ca.gov/drinking_water/services/funding/documents/2026/2025-26-dwsrf-iup.pdf. " +
      "Earlier plans, 2013-14 through 2024-25, are on the DWSRF Intended Use Plan (IUP) page: https://www.waterboards.ca.gov/drinking_water/services/funding/DWSRFIUP.html (it does not list 2025-26 or 2026-27). " +
      "Contact: DrinkingWaterSRF@waterboards.ca.gov, (916) 327-9978.",
    checked: "December 7, 2026",
  },
  {
    // checked on the CWSRF page, December 7, 2026
    id: "cwsrf-iup",
    name: "Clean Water State Revolving Fund Intended Use Plans",
    url: `${WB}/water_issues/programs/grants_loans/srf/`,
    match: [
      /\b(iups?|intended use plans?)\b.*\b(clean water|cwsrf|wastewater|sewer)\b|\b(clean water|cwsrf|wastewater|sewer)\b.*\b(iups?|intended use plans?)\b/i,
      /^(?!.*\b(drinking|dwsrf)\b).*\b(iups?|intended use plans?)\b/i,
    ],
    paths: ["/water_issues/programs/grants_loans/srf/"],
    text:
      "The State Water Board adopts a Clean Water State Revolving Fund Intended Use Plan (IUP) for each state fiscal year, after a draft for public comment. " +
      "Current: the adopted 2026-27 CWSRF IUP, posted 07/07/2026 under Latest Updates on the CWSRF page: https://www.waterboards.ca.gov/water_issues/programs/grants_loans/srf/docs/2026/cwsrf-iup-sfy2026-27-final.pdf. " +
      "The draft for public comment was posted 04/27/2026: https://www.waterboards.ca.gov/water_issues/programs/grants_loans/srf/docs/2026/draft-2026-27-cwsrf-iup.pdf. " +
      "The 2025-26 plan, posted 08/13/2025: https://www.waterboards.ca.gov/water_issues/programs/grants_loans/srf/docs/2026/cwsrf-iup-sfy2025-26-final.pdf. " +
      "Earlier plans are on the CWSRF Plans, Policies, Reports page: https://www.waterboards.ca.gov/water_issues/programs/grants_loans/srf/pubs.html. " +
      "Contact: CleanWaterSRF@waterboards.ca.gov, (916) 327-9978.",
    checked: "December 7, 2026",
  },
  {
    // checked on the Documents for Public Comment page and the Press Room / Public Notices page, December 7, 2026
    id: "public-comment-periods",
    name: "Documents for Public Comment",
    url: `${WB}/public_notices/comments/`,
    match: [
      /\bcomment(?:s|ing)?\s+(?:period|deadline|opportunit)\w*|\bopen (?:for|to) (?:public )?comment|\bpublic (?:comment|input|review) (?:period|opportunit)|\bworkshops?\b.*\b(open|upcoming|current|coming)\b|\bweigh in\b/i,
    ],
    paths: ["/public_notices/comments/"],
    text:
      "The State Water Board lists each comment period it opens on its Documents for Public Comment page, by deadline: the topic, its notice and program page, and the deadline to receive comments (usually noon). Comments are addressed to the Clerk to the Board unless the notice names another address. " +
      "Board workshops and hearings are on the Board Meeting Calendar (https://www.waterboards.ca.gov/board_info/calendar/). Each of the nine regional water boards posts its own comment periods on its own site. " +
      "Contact for Board meeting information and public comment instructions: Clerk to the Board, Board.Clerk@waterboards.ca.gov, (916) 341-5600 (Contact Us page).",
    checked: "December 7, 2026",
  },
  {
    // from the December 7 interview with a groundwater user: which GSA covers a farm, and SGMA meetings
    id: "sgma",
    name: "Sustainable Groundwater Management Act (SGMA)",
    url: `${WB}/sgma/`,
    match: [/\bsgma\b|\bgsas?\b|\bgsps?\b|groundwater sustainability (?:agenc|plan)|\bgears\b|groundwater extraction report|\bsub-?basins?\b/i],
    paths: ["/sgma/", "/water_issues/programs/gmp/"],
    text:
      "The State Water Board's SGMA pages cover State intervention, the groundwater basins subject to it (Groundwater Basins page: https://www.waterboards.ca.gov/sgma/groundwater_basins/), groundwater extraction reporting and fees, and public meetings. " +
      "To find which basin and groundwater sustainability agency (GSA) covers a location such as a farm, the Groundwater Basins page points to the Department of Water Resources GSA Map Viewer (https://sgma.water.ca.gov/webgis/index.jsp?appid=gasmaster&rz=true): click a location on the map or enter an address, then click the pin to see the basin and GSA for that location, with a link to the GSA's contact information. " +
      "SGMA meetings, office hours and Board items are listed on the SGMA Public Meetings page (https://www.waterboards.ca.gov/sgma/public_meetings.html). Groundwater extraction reports are filed in GEARS, the Groundwater Extraction Annual Reporting System. " +
      "Contact: Office of Sustainable Groundwater Management, SGMA@waterboards.ca.gov, 916-322-6508 (SGMA page).",
    checked: "December 7, 2026",
  },
  {
    id: "lahontan",
    name: "Lahontan Regional Water Board (Region 6)",
    url: `${WB}/lahontan/about_us/contact_us.html`,
    match: [/\btahoe\b|\blahontan\b|\bvictorville\b|\bmammoth\b|\btruckee\b/i],
    paths: ["/lahontan/"],
    text:
      "South Lake Tahoe Office: 2501 Lake Tahoe Blvd, So. Lake Tahoe, CA 96150; RB6-Lahontan@waterboards.ca.gov; main line (530) 542-5400.",
  },
];

const MAX_CARDS = 3;

/**
 * Cards for this conversation: the latest question's matches first, then earlier turns, then all turns read
 * together; matching search results only when none of those matched.
 */
export function matchPrograms(userTurns: string[], hits: Hit[] = [], max = MAX_CARDS): ProgramCard[] {
  const picked: ProgramCard[] = [];
  const add = (p: ProgramCard) => {
    if (picked.length < max && !picked.includes(p)) picked.push(p);
  };
  const fits = (p: ProgramCard, text: string) => p.match.some((re) => re.test(text)) && !p.unless?.test(text);
  const last = userTurns[userTurns.length - 1] ?? "";
  for (const p of PROGRAMS) if (fits(p, last)) add(p);
  const earlier = userTurns.slice(0, -1).join(" ");
  if (earlier) for (const p of PROGRAMS) if (fits(p, earlier)) add(p);
  // a program can take two turns to name ("I'm looking for funding" ... "to upgrade our sewage plant")
  if (earlier) for (const p of PROGRAMS) if (fits(p, `${earlier} ${last}`)) add(p);
  // Pages found can bring a card only when the visitor's words matched none: a cannabis page in the results
  // must not put the cannabis program's phone number on an answer about another kind of water right.
  if (!picked.length)
    for (const h of hits.slice(0, 4)) {
      const path = h.chunk.url.replace(/^https?:\/\/[^/]+/, "");
      for (const p of PROGRAMS) if (p.paths.some((pre) => path.startsWith(pre) || path.includes(pre))) add(p);
    }
  return picked;
}

/** A card in the same shape as a search result, so it is shown and cited like one. */
export function cardHit(p: ProgramCard): Hit {
  return {
    score: 0,
    chunk: {
      id: `program-${p.id}`,
      sourceId: "program-directory",
      url: p.url,
      title: `${p.name} (program directory)`,
      section: "Program directory",
      format: "html",
      heading: `Where to apply and who to contact (checked on the live page ${p.checked ?? CHECKED})`,
      text: p.text,
      date: p.checked ?? CHECKED,
    },
  };
}
