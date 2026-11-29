/**
 * Content of the real waterboards.ca.gov home page, copied on November 28, 2026, so the mockup looks like the
 * site the assistant would live on. Every link goes to the real site; images load from the real site too.
 * Update this file (not the page) when the home page changes.
 */

export const SITE = "https://www.waterboards.ca.gov";
const u = (path: string) => (path.startsWith("http") ? path : `${SITE}${path}`);

export const COPIED_ON = "November 28, 2026";

export const UTILITY_LINKS = [
  { label: "About Us", href: u("/about_us/") },
  { label: "Newsroom", href: u("/press_room/press_releases/") },
  { label: "Water Stories", href: u("/stories/") },
  { label: "Contact Us", href: u("/about_us/contact_us/") },
  { label: "Subscribe", href: u("/resources/email_subscriptions/") },
];

export const IMAGES = {
  caLogo: u("/images/cagov-logo-white.svg"),
  calepa: u("/images/calepa_icon_white.png"),
  boardLogo: u("/images/banner/web_menu_graphic_sb.png"),
};

export type NavIcon = "board" | "programs" | "drinking" | "quality" | "rights" | "funding" | "boards";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  links: { label: string; href: string }[];
}

export const NAV: NavItem[] = [
  {
    label: "Board",
    href: u("/board_info/"),
    icon: "board",
    links: [
      { label: "Board Members", href: u("/about_us/board_members/") },
      { label: "Current/Upcoming Agenda", href: u("/board_info/calendar/") },
      { label: "Past Agendas", href: u("/board_info/agendas/") },
      { label: "Past Meeting Minutes", href: u("/board_info/minutes/") },
      { label: "Petitions", href: u("/public_notices/petitions/") },
      { label: "Executive Director's Report", href: u("/board_info/exec_dir_rpts/") },
      { label: "Adopted Orders", href: u("/board_decisions/adopted_orders/") },
      { label: "Documents for Public Comment", href: u("/public_notices/comments/") },
      { label: "Press Releases", href: u("/press_room/press_releases/") },
      { label: "Strategic Planning", href: u("/board_info/priorities/index.html") },
      { label: "Plans and Policies", href: u("/plans_policies/") },
      { label: "Videos", href: u("/board_info/video.html") },
      { label: "Webcasts", href: "https://video.calepa.ca.gov/" },
      { label: "Public Participation", href: u("/board_info/calendar/") },
    ],
  },
  {
    label: "Programs",
    href: u("/water_issues/programs/"),
    icon: "programs",
    links: [
      { label: "AB 304 - Local Agency Oversight for Site Cleanup", href: u("/water_issues/programs/ab_304/") },
      { label: "Administrative Hearings Office", href: u("/water_issues/programs/administrative_hearings_office/") },
      { label: "Agriculture", href: u("/water_issues/programs/agriculture/") },
      { label: "Beaches & Ocean", href: u("/water_issues/programs/beaches/") },
      { label: "Cannabis Cultivation", href: u("/water_issues/programs/cannabis/") },
      { label: "Climate Change", href: u("/climate/") },
      { label: "Conservation", href: u("/conservation/") },
      { label: "Contracts", href: u("/contracts/") },
      { label: "Delta Watermaster", href: u("/water_issues/programs/delta_watermaster/") },
      { label: "Drought Information & Updates", href: u("/drought/") },
      { label: "Emergency Management Program (EMP)", href: u("/water_issues/programs/emp/") },
      { label: "Enforcement", href: u("/water_issues/programs/enforcement/") },
      { label: "Financial Assistance", href: u("/water_issues/programs/grants_loans/") },
      { label: "Groundwater", href: u("/water_issues/programs/groundwater/") },
    ],
  },
  {
    label: "Drinking Water",
    href: u("/drinking_water/programs/"),
    icon: "drinking",
    links: [
      { label: "Programs", href: u("/drinking_water/programs/") },
      { label: "Certificates and Licenses", href: u("/drinking_water/certlic/") },
      { label: "Operator Certification", href: u("/drinking_water/certlic/occupations/DWopcert.html") },
      { label: "Compliance", href: u("/drinking_water/programs/compliance/") },
      { label: "Districts", href: u("/drinking_water/programs/districts/") },
      { label: "Labs", href: u("/drinking_water/certlic/labs/") },
      { label: "Petitions", href: u("/drinking_water/programs/petitions/") },
    ],
  },
  {
    label: "Water Quality",
    href: u("/water_issues/programs/water_quality/"),
    icon: "quality",
    links: [
      { label: "Cannabis Cultivation", href: u("/water_issues/programs/cannabis/cannabis_water_quality.html") },
      { label: "Composting Facilities", href: u("/water_issues/programs/compost/") },
      { label: "Forestry Program", href: u("/water_issues/programs/outreach/education/industry/forestry.html") },
      { label: "Groundwater Cleanup", href: u("/water_issues/programs/groundwater/groundwater_cleanup.html") },
      { label: "Groundwater Information and Activities", href: u("/water_issues/programs/groundwater/") },
      { label: "Irrigated Agricultural Land Discharge Permitting", href: u("/water_issues/programs/agriculture/") },
      { label: "Land Disposal", href: u("/water_issues/programs/land_disposal/") },
      { label: "Non-point Source Pollution Planning, Grants, and Implementation", href: u("/water_issues/programs/nps/") },
      { label: "NPDES Point Source Permitting", href: u("/water_issues/programs/npdes/") },
      { label: "Oceans and Beaches", href: u("/water_issues/programs/ocean/") },
      { label: "Oil and Gas", href: u("/water_issues/programs/groundwater/sb4/") },
      { label: "Plans and Policies", href: u("/plans_policies/") },
      { label: "Recycled Water Policy and Research", href: u("/water_issues/programs/water_recycling_policy/") },
      { label: "Storage Tanks", href: u("/water_issues/programs/ust/") },
    ],
  },
  {
    label: "Water Rights",
    href: u("/waterrights/"),
    icon: "rights",
    links: [
      { label: "Programs", href: u("/waterrights/water_issues/programs/") },
      { label: "Bay Delta Program", href: u("/waterrights/water_issues/programs/bay_delta/") },
      { label: "Cannabis Cultivation", href: u("/water_issues/programs/cannabis/cannabis_water_rights.html") },
      { label: "Drought Information & Updates", href: u("/drought/") },
      { label: "Applications", href: u("/waterrights/water_issues/programs/applications/") },
      { label: "Fees", href: u("/waterrights/water_issues/programs/fees/") },
      { label: "Hearings", href: u("/waterrights/water_issues/programs/hearings/") },
      { label: "Decisions", href: u("/waterrights/board_decisions/adopted_orders/") },
      { label: "Petitions & Transfers", href: u("/waterrights/water_issues/programs/petitions/") },
      { label: "Public Notices", href: u("/waterrights/public_notices/") },
      { label: "Public Trust", href: u("/waterrights/water_issues/programs/public_trust_resources/") },
      { label: "Registrations", href: u("/waterrights/water_issues/programs/registrations/") },
      { label: "Revocation Information", href: u("/waterrights/water_issues/programs/enforcement/revocations/") },
      { label: "Reports", href: u("/waterrights/water_issues/programs/diversion_use/water_use.html") },
    ],
  },
  {
    label: "Financial Assistance",
    href: u("/water_issues/programs/grants_loans/"),
    icon: "funding",
    links: [],
  },
  {
    label: "Water Boards",
    href: u("/waterboards_map.html"),
    icon: "boards",
    links: [
      { label: "State Water Resources Control Board", href: u("/") },
      { label: "Water Boards Map", href: u("/waterboards_map.html") },
      { label: "Division of Drinking Water", href: u("/drinking_water/programs/") },
      { label: "Division of Financial Assistance", href: u("/water_issues/programs/grants_loans/") },
      { label: "Division of Water Quality", href: u("/water_issues/programs/") },
      { label: "Division of Water Rights", href: u("/waterrights/") },
      { label: "Region 1 - North Coast", href: u("/northcoast/") },
      { label: "Region 2 - San Francisco Bay", href: u("/sanfranciscobay/") },
      { label: "Region 3 - Central Coast", href: u("/centralcoast/") },
      { label: "Region 4 - Los Angeles", href: u("/losangeles/") },
      { label: "Region 5 - Central Valley", href: u("/centralvalley/") },
      { label: "Region 6 - Lahontan", href: u("/lahontan/") },
      { label: "Region 7 - Colorado River Basin", href: u("/coloradoriver/") },
      { label: "Region 8 - Santa Ana", href: u("/santaana/") },
      { label: "Region 9 - San Diego", href: u("/sandiego/") },
    ],
  },
];

export const SLIDES = [
  {
    title: "CalWATRS",
    text: "Explore CalWATRS, the State Water Board's new online water rights data system and mapping tool.",
    image: u("/images/header/homepage_images/upward-calwatrs.webp"),
    href: u("/upward/calwatrs/"),
  },
  {
    title: "Conservation as a Way of Life",
    text: "The State Water Board approved a nation-leading conservation regulation to create a new way of managing urban water use.",
    image: u("/images/header/homepage_images/conservation-way-of-life.webp"),
    href: u("/conservation/regs/water_efficiency_legislation.html"),
  },
  {
    title: "State Water Resources Control Board’s role in the Sustainable Groundwater Management Act (SGMA)",
    text: "",
    image: u("/images/header/homepage_images/sustainable-groundwater-management-act-sgma.webp"),
    href: u("/water_issues/programs/sgma/"),
  },
  {
    title: "Temporary Groundwater Recharge Permits",
    text: "New streamlined temporary permits can help further state efforts to capture and preserve stormwater during high flow events.",
    image: u("/images/header/homepage_images/temporary-groundwater-recharge-permits.webp"),
    href: u("/waterrights/water_issues/programs/applications/groundwater_recharge/"),
  },
  {
    title: "Lead & Copper Rule",
    text: "Learn about revisions and improvements issued regarding this federal rule, created to protect public health by reducing lead and copper levels in drinking water.",
    image: u("/images/header/homepage_images/lead-copper-rule.webp"),
    href: u("/lead-copper-rule/"),
  },
  {
    title: "State Water Board Racial Equity Action Plan",
    text: "The 2024 Annual Update is available and documents the progress made toward the actions prioritized for 2023 through 2025.",
    image: u("/images/header/homepage_images/racial-equity-action-plan.webp"),
    href: u("/racial_equity/"),
  },
];

export interface EventItem {
  title: string;
  href: string;
  date: string;
  canceled?: boolean;
  links?: { label: string; href: string }[];
}

/** Three columns, as on the site. */
export const EVENTS: EventItem[][] = [
  [
    {
      title:
        "Consideration of Approval of an amendment to the Water Quality Control Plan for the Santa Ana River Basin to extend the schedule for attaining the Middle Santa Ana River Watershed Total Maximum Daily Loads for bacterial indicators in Wet Winter Conditions",
      href: u("/board_info/calendar/#20261201"),
      date: "December 1, 2026",
      links: [
        { label: "Notice", href: u("/board_info/calendar/docs/2026/dec/notice-msarapproval.pdf") },
        { label: "Program Page", href: u("/santaana/water_issues/programs/tmdl/msar_bacteria_tmdl.html") },
      ],
    },
    {
      title:
        "Consideration of Approval of an amendment to the Water Quality Control Plan for the Santa Ana River Basin to revise the Nutrient Total Maximum Daily Loads for Lake Elsinore and Canyon Lake, San Jacinto River Watershed, Riverside County California",
      href: u("/board_info/calendar/#20261201a"),
      date: "December 1, 2026",
      links: [
        { label: "Notice", href: u("/board_info/calendar/docs/2026/dec/notice-leclapproval.pdf") },
        { label: "Program Page", href: u("/santaana/water_issues/programs/tmdl/elsinore_tmdl.html") },
      ],
    },
  ],
  [
    {
      title: "Board Meeting",
      href: u("/board_info/calendar/#20261201b"),
      date: "December 1, 2026",
      links: [
        { label: "Agenda", href: u("/board_info/agendas/2026/dec/12012026-agenda.pdf") },
        { label: "Agenda en Español", href: u("/board_info/agendas/2026/dec/12012026-agenda-sp.pdf") },
      ],
    },
    { title: "Board Workshop", href: u("/board_info/calendar/#20261202"), date: "December 2, 2026", canceled: true },
    {
      title: "SAFER Drinking Water Program: Advisory Group Meeting #4",
      href: u("/board_info/calendar/#20261204"),
      date: "December 4, 2026",
      links: [
        { label: "Notice", href: u("/board_info/calendar/docs/2026/dec/notice-2026saferagm4.pdf") },
        { label: "Program Page", href: u("/safer/") },
      ],
    },
  ],
  [
    {
      title: "Constituents of Emerging Concern Listening Session (9:00-11:00 a.m.)",
      href: u("/board_info/calendar/#20261214"),
      date: "December 14, 2026",
      links: [
        { label: "Notice", href: u("/board_info/calendar/docs/2026/dec/notice-ceclisteningses.pdf") },
        { label: "Program Page", href: u("/water_issues/programs/cec/index.html") },
      ],
    },
  ],
];

export const MEETING_LINKS = [
  { label: "Remote Meeting", href: u("/board_info/remote_meeting/"), after: " - Information on how to participate in State Water Board meetings remotely", icon: "remote" as const },
  { label: "2026 Meeting Calendar", href: u("/board_info/calendar/index.html"), icon: "calendar" as const },
  { label: "Meeting broadcasts", href: "https://video.calepa.ca.gov/", icon: "video" as const },
];

export const EXAMS = [
  { label: "Drinking Water Operator Certification Exam", href: u("/drinking_water/certlic/occupations/DWopcert.html") },
  { label: "Wastewater Operator Certification Exam", href: u("/water_issues/programs/operator_certification/operator_certification.html") },
];

export const IN_FOCUS = [
  {
    title: "The Bay-Delta Plan Update",
    body: [
      "The State Water Board adopted an update to the Bay-Delta Plan for the Sacramento River on October 29, 2026. State Water Board Chair Joaquin Esquivel opened the first day of the two-day meeting with policy remarks reflecting on the new framework, which outlines a collaborative path forward to protect the Bay-Delta into the future.",
    ],
    media: { kind: "video" as const, href: u("/board_info/video.html"), label: "Watch Board meeting videos" },
  },
  {
    title: "El Niño Resources and Permits",
    body: [
      "Get [resources] to prepare and respond to the record-breaking El Niño season.",
      "Find support for [emergency permits] related to El Niño events.",
    ],
    links: {
      resources: u("/water_issues/programs/emp/el-nino.html"),
      "emergency permits": u("/water_issues/programs/emp/el-nino-emergency-permitting.html"),
    } as Record<string, string>,
    media: { kind: "image" as const, src: "https://waterboards.ca.gov/images/in-focus/el-nino.webp", alt: "Road sign that says 'Flooded'" },
  },
  {
    title: "Groundwater Recharge Permits",
    body: [
      "85% of Californians depend on groundwater for all or part of their water needs.",
      "Faster, lower-cost, 5-year permits allow California to store more water underground for future droughts.",
    ],
    cta: { label: "Get the Facts", href: u("/waterrights/water_issues/programs/applications/groundwater_recharge/permits.html") },
    media: {
      kind: "image" as const,
      src: u("/waterrights/water_issues/programs/applications/groundwater_recharge/images/groundwater-stormwater-graphic.jpg"),
      alt: "Diverted excess stormwater refilling groundwater",
    },
  },
  {
    title: "Meet the former spy plane mechanic helping California prepare for El Niño",
    kicker: "The State Water Board’s Digital Publication, Ebb and Flow",
    body: ["Learn more about Krystle Taylor and the Water Boards' El Niño playbook."],
    cta: { label: "Read the Story", href: u("/stories/2026/krystle-taylor-el-nino-readiness.html") },
    media: { kind: "image" as const, src: u("/images/in-focus/krystle-taylor.webp"), alt: "Krystle Taylor in front of the Blackbird plane" },
  },
];

export const ANNOUNCEMENTS = [
  {
    label: "State Water Board fines Stockton East Water District after investigation into foul-smelling drinking water (11/06/2026)",
    href: u("/press_room/press_releases/2026/pr20261106-state-water-board-fines-stockton-east-water-district.html"),
  },
  {
    label: "State Water Board approves water right for Sites Reservoir (11/04/2026)",
    href: u("/press_room/press_releases/2026/pr20261104-state-water-board-approves-water-right-for-sites-reservoir.html"),
  },
  {
    label: "Lahontan Water Board secures $4.1M to protect drinking water in South Lake Tahoe (10/30/2026)",
    href: u("/press_room/press_releases/2026/pr20261030-lahontan-water-board-protects-south-lake-tahoe-drinking-water.html"),
  },
];

export const LEADERS = [
  { role: "California Governor", name: "Gavin Newsom", link: "Visit Governor's Website", href: "https://www.gov.ca.gov/" },
  {
    role: "Secretary for Environmental Protection",
    name: "Yana Garcia",
    link: "Visit the Secretary's page",
    href: "https://calepa.ca.gov/yana-garcia-secretary-for-environmental-protection/",
  },
  { role: "Board Chair", name: "E. Joaquin Esquivel", link: "Visit the Water Board Members' page", href: u("/about_us/board_members/") },
  { role: "Executive Director", name: "Eric Oppenheimer", link: "Visit the Executive Team page", href: u("/about_us/board_members/leadership.html") },
];

export const SOCIAL = [
  { label: "Facebook", href: "https://www.facebook.com/CaliforniaWaterBoards" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/state-water-resources-control-board" },
  { label: "X", href: "https://x.com/CaWaterBoards" },
  { label: "Instagram", href: "https://www.instagram.com/ca.water.boards/" },
  { label: "YouTube", href: "https://www.youtube.com/channel/UCGArzB_cw0ZCPtBHravW2hA" },
  { label: "TikTok", href: "https://www.tiktok.com/@cawaterboards" },
];

export const MOST_VISITED = [
  { label: "Drinking Water Treatment & Distribution System Operators", href: u("/drinking_water/certlic/occupations/DWopcert.html") },
  { label: "Water Conservation Portal Emergency Regulations", href: u("/conservation/regs/emergency_regulation.html") },
  { label: "Drinking Water Programs", href: u("/drinking_water/programs/") },
  { label: "Wastewater Operator Certification Program", href: u("/water_issues/programs/operator_certification/operator_certification.html") },
  { label: "State and Regional Water Boards Map", href: u("/waterboards_map.html") },
  { label: "Public Water Systems Operator Certification Program", href: u("/water_issues/programs/operator_certification/") },
  { label: "Water Quality Programs", href: u("/water_issues/programs/") },
  { label: "Board Meeting Information and Calendar", href: u("/board_info/calendar/") },
  { label: "Board Meeting Information Videos", href: u("/board_info/video.html") },
  { label: "Environmental Laboratory Accreditation Program (ELAP)", href: u("/drinking_water/certlic/labs/") },
  { label: "Industrial Stormwater Program", href: u("/water_issues/programs/stormwater/industrial.html") },
  { label: "Storm Water Industrial Classification Codes (SIC)", href: u("/water_issues/programs/stormwater/sicnum.shtml") },
  { label: "Storm Water Program", href: u("/water_issues/programs/stormwater/") },
  { label: "Industrial General Permit 2014-0057-DWQ", href: u("/water_issues/programs/stormwater/igp_20140057dwq.html") },
  { label: "SMARTS - Industrial Help Guides", href: u("/water_issues/programs/stormwater/smarts/industrial/indst_help_guides.html") },
  { label: "Information for Public Drinking Water Systems", href: u("/drinking_water/certlic/drinkingwater/publicwatersystems.html") },
  { label: "Search Beach Monitoring Data", href: u("/water_issues/programs/beaches/search_beach_mon.html") },
  { label: "Contact Us", href: u("/about_us/contact_us/index.html") },
  { label: "Per- and Polyfluoroalkyl Substances (PFAS)", href: u("/pfas/") },
  { label: "Water Rights Programs", href: u("/waterrights/") },
  { label: "California Drinking Water Related Laws", href: u("/drinking_water/certlic/drinkingwater/Lawbook.html") },
];

export const FOOTER_COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Statewide Campaigns",
    links: [
      { label: "EPA Water Sense", href: "https://www.epa.gov/watersense" },
      { label: "Report an Environmental Concern", href: "https://calepa.ca.gov/enforcement/complaints/" },
      { label: "Save Our Water", href: "https://saveourwater.com/" },
      { label: "Flex Alert", href: "https://www.flexalert.org/" },
      { label: "Register to Vote", href: "https://registertovote.ca.gov/" },
    ],
  },
  {
    title: "Quick Links",
    links: [
      { label: "Board Agendas", href: u("/board_info/agendas/") },
      { label: "Fees", href: u("/resources/fees/") },
      { label: "Make a Payment", href: u("/make_a_payment/") },
      { label: "Know your Rights", href: u("/about_us/public_participation/participation_and_accommodation/#grievance_procedure") },
      { label: "Help / Business Help", href: u("/resources/help.html") },
      { label: "Uniform Grants Guidance", href: u("/uniform_grants_guidance/") },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "OIMA", href: u("/resources/oima/") },
      { label: "CEDEN", href: "https://ceden.waterboards.ca.gov/" },
      { label: "Data & Databases", href: u("/resources/data_databases/") },
      { label: "Drought Information", href: u("/waterrights/water_issues/programs/drought/") },
      { label: "FAAST", href: "https://faast.waterboards.ca.gov/" },
      { label: "Request Language Services", href: u("/about_us/public_participation/language-access.html") },
      { label: "Solicitar Servicios Lingüísticos", href: u("/about_us/public_participation/language-access.html") },
      { label: "My Water Quality", href: "https://mywaterquality.ca.gov/" },
      { label: "Performance Report", href: u("/about_us/performance_report/") },
      { label: "Strategic Planning", href: u("/board_info/priorities/") },
      { label: "Tribal Affairs", href: u("/about_us/public_participation/tribal_affairs/") },
      { label: "Wastewater Arrearage Payment", href: u("/arrearage_payment_program/") },
      { label: "Website Index", href: u("/resources/website_index.html") },
    ],
  },
  {
    title: "Working with the Board",
    links: [
      { label: "Abbreviations and Acronyms", href: u("/publications_forms/available_documents/water_words/acronyms.pdf") },
      { label: "Decisions Pending & Opportunities for Public Participation", href: u("/board_info/calendar/") },
      { label: "Employment", href: u("/about_us/employment/") },
      { label: "Frequently Asked Questions", href: u("/resources/faqs/") },
      { label: "Grants & Loans", href: u("/water_issues/programs/grants_loans/") },
      { label: "Laws / Regulations", href: u("/laws_regulations/") },
      { label: "Plans / Policies", href: u("/plans_policies/") },
      { label: "Public Records Center", href: u("/resources/public_records/") },
      { label: "Publications / Forms", href: u("/publications_forms/") },
    ],
  },
];

export const LEGAL_LINKS = [
  { label: "Back to Top", href: "#top" },
  { label: "Conditions of Use", href: u("/conditions_of_use.html") },
  { label: "Privacy Policy", href: u("/privacy_policy.html") },
  { label: "Accessibility", href: u("/accessibility.html") },
  { label: "Contact Us", href: u("/about_us/contact_us/index.html") },
];

/** Questions the assistant panel offers; each one touches a program from the most-visited list. */
export const STARTERS = [
  "How much is the grade 2 drinking water operator exam?",
  "When is my annual water use report due?",
  "Do I need a storm water permit for my business?",
  "Who do I tell if I see someone dumping into a creek?",
];
