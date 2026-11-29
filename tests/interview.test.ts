import assert from "node:assert/strict";
import { test } from "node:test";
import { cardHit, matchPrograms } from "../lib/programs";
import { systemInstruction } from "../lib/prompt";
import type { Hit } from "../lib/retrieval";
import { linkSegments } from "../lib/systems";

// Changes from the November 24 user interview (see README, "Interview feedback").

const ids = (turns: string[], hits: Hit[] = []) => matchPrograms(turns, hits).map((p) => p.id);

test("a time extension question brings the card that says where location changes the requirements", () => {
  const got = ids(["Who do I contact about filing a water rights time extension request at the State Board?"]);
  assert.ok(got.includes("water-right-time-extensions"), got.join());
  const card = cardHit(matchPrograms(["I need an extension of time on my water right permit"]).find((p) => p.id === "water-right-time-extensions")!);
  assert.match(card.chunk.text, /Marin, Sonoma/);
  assert.match(card.chunk.text, /CalWATRS/);
  // a change petition is not a time extension
  assert.ok(!ids(["I hold a water right license and I want to move the point where I divert the water."]).includes("water-right-time-extensions"));
});

test("a pre-1914 question brings the courts-and-attorneys card, and no cannabis contact from the pages found", () => {
  const cannabisPage: Hit = {
    score: 1,
    chunk: { id: "c", sourceId: "c", url: "https://www.waterboards.ca.gov/water_issues/programs/cannabis/water_rights.html", title: "Cannabis water rights", section: "", format: "html", text: "t" },
  };
  const got = ids(["For pre-1914 appropriative water rights, am I allowed to store water if the original right only allows direct diversions?"], [cannabisPage]);
  assert.ok(got.includes("pre-1914-riparian"), got.join());
  assert.ok(!got.includes("cannabis"), got.join());
  // a page found still brings its card when the visitor's words match no program
  assert.ok(ids(["what does low risk closure mean"], [{ ...cannabisPage, chunk: { ...cannabisPage.chunk, url: "https://www.waterboards.ca.gov/water_issues/programs/ust/faq.html" } }]).includes("ust-cleanup"));
});

test("hearing questions bring the Administrative Hearings Office card", () => {
  assert.ok(ids(["Is there a hearing scheduled for the Sites Reservoir water right petition?"]).includes("aho"));
  assert.ok(ids(["Where can I watch AHO hearings?"]).includes("aho"));
  assert.ok(!ids(["How much is my annual water right fee?"]).includes("aho"));
});

test("record lookups and the new water rights pages become links", () => {
  const segs = linkSegments(
    "Use Search Records & Documents in CalWATRS or the Milestone Summary Report. See the Water Rights FAQs, the list of consulting attorneys who work with water rights, " +
      "and the Administrative Hearings Office (AHO) page, or email AdminHrgOffice@waterboards.ca.gov.",
  );
  const links = Object.fromEntries(segs.filter((s) => s.href).map((s) => [s.text, s.href]));
  assert.equal(links["Search Records & Documents"], "https://calwatrs.waterboards.ca.gov/portal/s/search-information");
  assert.equal(links["CalWATRS"], "https://calwatrs.waterboards.ca.gov/portal/s");
  assert.equal(links["Milestone Summary Report"], "https://calwatrs.waterboards.ca.gov/portal/s/milestone-summary-report");
  assert.equal(links["Water Rights FAQs"], "https://www.waterboards.ca.gov/waterrights/board_info/faqs.html");
  assert.equal(links["list of consulting attorneys who work with water rights"], "https://www.waterboards.ca.gov/waterrights/board_info/consulting-attorneys.html");
  assert.equal(links["Administrative Hearings Office (AHO) page"], "https://www.waterboards.ca.gov/water_issues/programs/administrative_hearings_office/");
  assert.equal(links["AdminHrgOffice@waterboards.ca.gov"], "mailto:AdminHrgOffice@waterboards.ca.gov");
});

test("the prompt asks for the source document over a summary, and no contact from the wrong program", () => {
  const p = systemInstruction("November 29, 2026");
  assert.match(p, /Point to the source, not a summary/);
  assert.match(p, /the excerpt with the main fact first/);
  assert.match(p, /never give the contact of a different program/);
  assert.match(p, /where the project is or how big it is/);
  assert.match(p, /do not give a staff phone number/);
});
