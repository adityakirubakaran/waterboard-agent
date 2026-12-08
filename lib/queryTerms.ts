/**
 * Visitors say "test", "license" and "how much"; Water Board pages say "examination", "certificate" and "fee".
 * This writes one extra search query that adds the site's own words to the question, without calling a model,
 * so the search finds the official schedule or form even when the query-rewrite step is off or misses a term.
 */

const ROMAN = ["", "I", "II", "III", "IV", "V"];

const TERMS: [RegExp, string][] = [
  [/\b(?:tests?|exams?|testing)\b/i, "examination"], // not for testing water itself, see WATER_TESTING
  [/\blicen[cs](?:e[sd]?|ing)\b/i, "certificate certification"],
  [/\b(?:how much|costs?|price[sd]?|pricing|charges?|expensive|fees?)\b/i, "fee schedule"],
  [/\b(?:sewage|sewer plant)\b/i, "wastewater"],
  [/\b(?:appeal|challenge)\b/i, "petition for review"],
  [/\bgas station tanks?\b/i, "underground storage tank UST"],
  [/\bstock ?ponds?\b/i, "Livestock Stockpond registration"],
  [/\b(?:credit|debit) cards?\b|\bpay(?:ing)? online\b/i, "payment methods accepted ACH EFT electronic payment"],
  [/\b(?:written|public) comments?\b/i, "comment letters commentletters agenda deadline"],
  [/\bwater quality (?:rules|standards|regulations)\b/i, "Basin Plan water quality control plan"],
  [/\b(?:my|our)\b.*\b(?:status|processed|owe|balance|account|application)\b/i, "program contact phone email"],
  // from the November 30 interview: "WWTP licensing", "reciprocity", invoices, violation history
  [/\bwwtp\b/i, "wastewater treatment plant operator"],
  [/\breciprocity\b/i, "examination waiver"],
  [/\binvoices?\b/i, "fee invoice information WDID"],
  [/\bviolations?\b.*\b(?:history|how many|count|since|from \d{4})\b|\bhow many violations\b/i, "CIWQS violation reports facility at-a-glance"],
  // from the December 7 interview: groundwater users write the acronyms, the pages often spell them out
  [/\bsgma\b/i, "Sustainable Groundwater Management Act"],
  [/\bgsas?\b/i, "groundwater sustainability agency agencies"],
  [/\bgsps?\b/i, "groundwater sustainability plan"],
  [/\bgears\b/i, "Groundwater Extraction Annual Reporting System"],
  [/\b(?:meetings?|hearings?|workshops?|office hours)\b/i, "public meetings calendar notice"],
  // testing a well or tap water is not an operator exam
  [/\bwells?\b.*\btest|\btest\w*\b.*\bwells?\b/i, "domestic well water testing program directory"],
  [/\b(?:certified|accredited|state[- ]approved)\s+(?:labs?|laborator(?:y|ies))\b|\blabs?\b.*\b(?:test|testing|sample)\b/i, "ELAP accredited laboratory"],
];

/** Testing water, a well or a sample: the operator-exam word "examination" would send the search astray. */
const WATER_TESTING = /\b(?:wells?|labs?|laborator(?:y|ies)|samples?|sampling)\b|\b(?:water|tap) (?:testing|tests?)\b|\btest(?:ing)? (?:my |the |our )?(?:well|water|tap)\b/i;

export function officialTermsQuery(question: string): string | undefined {
  const q = question.replace(/\s+/g, " ").trim();
  const add: string[] = [];
  for (const [re, terms] of TERMS) {
    if (!re.test(q)) continue;
    if (terms === "examination" && WATER_TESTING.test(q)) continue;
    add.push(terms);
  }
  const words = new Set(q.toLowerCase().split(/\W+/));
  const extra = [...new Set(add.join(" ").split(" "))].filter((w) => !words.has(w.toLowerCase()));
  // wastewater grades are written "Grade II"; drinking water grades are T1-T5 and D1-D5
  for (const m of q.matchAll(/\bgrade\s*([1-9])\b/gi)) {
    const n = Number(m[1]);
    // operator grades stop at 5 (I to V, T5, D5), so a higher grade needs the program's contact, not a fee
    if (n > 5) {
      extra.push("grades I to V program contact phone email");
      continue;
    }
    extra.push(`Grade ${ROMAN[n]}`);
    if (/drinking|treatment|distribution/i.test(q)) extra.push(`T${n} D${n}`);
  }
  return extra.length ? `${q} ${extra.join(" ")}` : undefined;
}
