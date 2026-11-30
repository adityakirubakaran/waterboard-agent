import type { Hit } from "./retrieval";

/**
 * Fee estimates from the published method. The Water Boards publish how a permit's annual fee is worked out
 * (California Code of Regulations, title 23, section 2200), not each permittee's bill; a city wastewater
 * manager asked the assistant to apply the method to his plant. The arithmetic is done here, not by the model.
 *
 * FY 2026-27 Water Quality Fee Schedule, checked November 30, 2026:
 * - 2200(b)(8): $3,630 plus $6,418 multiplied by the permitted flow in mgd, up to $907,519 (design flow if no
 *   permitted flow), for public wastewater treatment facilities and all other NPDES permits except (b)(9),
 *   (b)(10) and (c)
 * - public wastewater treatment facilities with approved pretreatment programs: $10,000 surcharge
 * - 2200.8 water recycling: producing non-potable recycled water $2,800, potable $16,000; distribution or use
 *   $1,500 (as surcharges for facilities that pay a section 2200 annual fee)
 * For the City of San Luis Obispo's plant (5.4 mgd, pretreatment program, recycled water) this gives
 * $51,087.20; the public invoice search shows its latest annual invoice as $51,087.
 */
export const WQ_SCHEDULE = {
  fiscalYear: "2026-27",
  title: "FY 2026-27 Water Quality Fee Schedule",
  url: "https://www.waterboards.ca.gov/resources/fees/stakeholder/docs/2026/fy2627-wq-feeschedule.pdf",
  npdesPage: 16,
  npdesBase: 3630,
  npdesPerMgd: 6418,
  npdesMax: 907519,
  pretreatment: 10000,
  recycledNonPotable: 2800,
  recycledPotable: 16000,
  recycledUse: 1500,
};

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Questions about wastewater / NPDES permit fees (not stormwater, not water rights). */
export const NPDES_FEE_CONTEXT = /\b(npdes|wastewater|waste water|treatment plant|wwtp|wrrf|water (?:resource )?recovery facility|sewage|sewer plant|potw)\b/i;
export const FEE_WORDS = /\b(fees?|invoices?|bill(?:ed|s)?|cost|how much|estimate)\b/i;

export interface NpdesFeeInputs {
  mgd: number;
  /** where the flow came from, shown to the model ("Order R3-2024-0001: permitted flow (5.4 MGD)") */
  flowSource: string;
  pretreatment?: boolean;
  recycledWater?: "non-potable" | "potable";
}

export function npdesFee(mgd: number) {
  const raw = WQ_SCHEDULE.npdesBase + WQ_SCHEDULE.npdesPerMgd * mgd;
  return Math.round(Math.min(raw, WQ_SCHEDULE.npdesMax) * 100) / 100;
}

/** An excerpt with the worked estimate, cited to the fee schedule page that has the formula. */
export function feeEstimateHit(inp: NpdesFeeInputs): Hit {
  const s = WQ_SCHEDULE;
  const base = npdesFee(inp.mgd);
  const lines = [
    `Section 2200(b)(8) of the ${s.title}: the annual fee for an NPDES permit for a public wastewater treatment facility (and all other NPDES permits except those in (b)(9), (b)(10) and (c)) equals ${usd(s.npdesBase)} plus ${usd(s.npdesPerMgd)} multiplied by the permitted flow in million gallons per day (mgd), up to ${usd(s.npdesMax)}, plus any surcharges. If no permitted flow is specified, the design flow is used.`,
    `Flow used: ${inp.mgd} mgd (${inp.flowSource}).`,
    `Base fee: ${usd(s.npdesBase)} + ${usd(s.npdesPerMgd)} × ${inp.mgd} = ${usd(base)}.`,
  ];
  let total = base;
  const parts: string[] = [];
  if (inp.pretreatment) {
    total += s.pretreatment;
    parts.push(`${usd(s.pretreatment)} pretreatment program surcharge (public wastewater treatment facilities with approved pretreatment programs)`);
  }
  if (inp.recycledWater) {
    const add = inp.recycledWater === "potable" ? s.recycledPotable : s.recycledNonPotable;
    total += add;
    parts.push(`${usd(add)} recycled water production surcharge (section 2200.8, ${inp.recycledWater} recycled water)`);
  }
  if (parts.length) lines.push(`Surcharges that the permit text shows apply: ${parts.join("; ")}. Estimated total: ${usd(Math.round(total * 100) / 100)}.`);
  const notShown = [
    !inp.pretreatment && `${usd(s.pretreatment)} if the facility has an approved pretreatment program`,
    !inp.recycledWater && `${usd(s.recycledNonPotable)} (non-potable) or ${usd(s.recycledPotable)} (potable) if the permit covers producing recycled water`,
    `${usd(s.recycledUse)} if it also covers distributing or using recycled water`,
  ].filter(Boolean);
  lines.push(`Other surcharges that may apply: ${notShown.join("; ")}.`);
  lines.push("This is an estimate worked out from the published fee schedule, not an invoice; the annual invoice is the official amount.");
  return {
    score: 0,
    chunk: {
      id: "fee-estimate",
      sourceId: "fee-estimate",
      url: s.url,
      title: s.title,
      section: "Fee estimate",
      format: "pdf",
      page: s.npdesPage,
      heading: "FEE ESTIMATE worked out by the assistant from the schedule's formula",
      text: lines.join("\n"),
    },
  };
}

/** The NPDES fee formula alone, for when the flow is not known yet. */
export function feeMethodHit(): Hit {
  const s = WQ_SCHEDULE;
  return {
    score: 0,
    chunk: {
      id: "fee-method",
      sourceId: "fee-estimate",
      url: s.url,
      title: s.title,
      section: "Fee method",
      format: "pdf",
      page: s.npdesPage,
      heading: "FEE METHOD from the schedule (no flow known yet)",
      text:
        `Section 2200(b)(8) of the ${s.title}: an NPDES permit for a public wastewater treatment facility (and other NPDES permits except (b)(9), (b)(10) and (c)) pays ${usd(s.npdesBase)} plus ${usd(s.npdesPerMgd)} multiplied by the permitted flow in mgd, up to ${usd(s.npdesMax)}, plus surcharges: ${usd(s.pretreatment)} for an approved pretreatment program, and under section 2200.8 ${usd(s.recycledNonPotable)} (non-potable) or ${usd(s.recycledPotable)} (potable) for producing recycled water and ${usd(s.recycledUse)} for distributing or using it. ` +
        "With the permit's order number or its permitted flow in mgd, the assistant can work out an estimate.",
    },
  };
}

/** What the permit's own text says about the surcharges. */
export function surchargesFromText(texts: string[], typed: string): Pick<NpdesFeeInputs, "pretreatment" | "recycledWater"> {
  const all = `${texts.join("\n")}\n${typed}`;
  const pretreatment = /approved\s+(?:POTW\s+)?pretreatment\s+program/i.test(all) || /\bpretreatment\b/i.test(typed);
  // only a plain statement that the facility produces recycled water; otherwise it is listed as "may apply"
  const recycled = /recycled water production|produc(?:es|ed|ing)\s+(?:\w+\s+){0,3}recycled water/i.test(all);
  const potable = /potable reuse|potable recycled/i.test(all) && !/non-?potable/i.test(all);
  return { pretreatment, recycledWater: recycled ? (potable ? "potable" : "non-potable") : undefined };
}
