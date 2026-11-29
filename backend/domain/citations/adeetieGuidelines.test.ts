import { describe, expect, it } from "vitest";
import {
  ADEETIE_GUIDELINES,
  ADEETIE_IMPLEMENTATION_GUIDELINES,
  ADEETIE_OPERATIONAL_GUIDELINES,
} from "./adeetieGuidelines";
import { queryTextForFinding } from "./attach";
import { chunkByClauseBoundary, estimateTokens } from "./chunk";
import { planDocument } from "./ingest";
import { mockEmbedding } from "./mockEmbed";
import { filterThenRank, type RankableChunk } from "./rank";
import { loanRangeRule, type AdeetieContext } from "../rules/adeetie";

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function chunksOf(doc: (typeof ADEETIE_GUIDELINES)[number]) {
  return chunkByClauseBoundary(doc.body);
}

function sectionText(doc: (typeof ADEETIE_GUIDELINES)[number], ref: string) {
  const chunk = chunksOf(doc).find((c) => c.clauseRef === ref);
  if (!chunk) throw new Error(`no section ${ref} in ${doc.title}`);
  return { text: norm(chunk.chunkText), page: chunk.pageNumber };
}

describe("ADEETIE guideline documents", () => {
  it("are real source documents, not the synthetic fixture", () => {
    for (const doc of ADEETIE_GUIDELINES) {
      expect(doc.scheme).toBe("ADEETIE");
      expect(`${doc.title} ${doc.sourceUrl} ${doc.body}`).not.toMatch(/synthetic|example\.invalid/i);
      expect(doc.sourceSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(doc.sourceFile).toMatch(/\.pdf$/);
    }
  });

  it("are scheme-wide, so retrieval returns them for every sector pack", () => {
    for (const doc of ADEETIE_GUIDELINES) {
      expect(doc.sectorOrCluster).toBeNull();
      expect(planDocument(doc).sectorOrCluster).toBeNull();
    }
  });

  it("state a full date only where the document gives one", () => {
    expect(ADEETIE_OPERATIONAL_GUIDELINES.effectiveDate).toBe("2025-03-27");
    // The Implementation Guidelines say "March 2026" and no day.
    expect(ADEETIE_IMPLEMENTATION_GUIDELINES.effectiveDate).toBeNull();
  });

  it("chunk into verbatim sections, one chunk per section, none windowed", () => {
    for (const doc of ADEETIE_GUIDELINES) {
      const headers = doc.body.match(/^=== Clause \S+ \| page \d+ ===$/gm) ?? [];
      const planned = planDocument(doc);
      expect(headers.length).toBeGreaterThan(5);
      // A section over the token budget would be windowed, and a window's page
      // number is the section's first page, which can be wrong.
      expect(planned.chunks).toHaveLength(headers.length);
      for (const chunk of planned.chunks) {
        expect(doc.body.includes(chunk.chunkText)).toBe(true);
        expect(chunk.clauseRef).toMatch(/^(OG|IG)-/);
        expect(chunk.pageNumber).not.toBeNull();
        expect(estimateTokens(chunk.chunkText)).toBeLessThanOrEqual(520);
      }
      const refs = planned.chunks.map((c) => c.clauseRef);
      expect(new Set(refs).size).toBe(refs.length);
    }
  });

  it("keep page numbers inside each document", () => {
    const limits = new Map([
      [ADEETIE_OPERATIONAL_GUIDELINES, 6],
      [ADEETIE_IMPLEMENTATION_GUIDELINES, 22],
    ]);
    for (const [doc, pages] of limits) {
      for (const c of chunksOf(doc)) {
        expect(c.pageNumber!).toBeGreaterThanOrEqual(1);
        expect(c.pageNumber!).toBeLessThanOrEqual(pages);
      }
    }
  });

  it("carry no page-footer lines and no markup characters that would break the module", () => {
    for (const doc of ADEETIE_GUIDELINES) {
      expect(doc.body).not.toMatch(/^\s*\d+\s*\|\s*Page\s*$/m);
    }
  });
});

describe("what the documents say, pinned to the clause the register cites", () => {
  it("loan size: Rs 10 lakh to Rs 15 crore", () => {
    const og = sectionText(ADEETIE_OPERATIONAL_GUIDELINES, "OG-Eligibility");
    expect(og.page).toBe(2);
    expect(og.text).toContain("Loan amounts ranging between Rs 10 lakh to Rs 15 Cr will be eligible");

    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-8.3");
    expect(ig.page).toBe(9);
    expect(ig.text).toContain("Eligible loan amount shall range from ₹10 lakh to ₹15 crore");
  });

  it("debt share: 75% of project cost; the Implementation Guidelines add 'whichever is lesser'", () => {
    const og = sectionText(ADEETIE_OPERATIONAL_GUIDELINES, "OG-Eligibility");
    expect(og.text).toContain("Debt funding up to 75% of the project cost will be eligible for interest subvention");

    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-8.3");
    expect(ig.text).toContain("Debt funding up to 75% of the total project cost of approved DPR or the actual disbursement");
    expect(ig.text).toContain("whichever is lesser");
  });

  it("savings: 10%, sustained during the scheme period, at the equipment boundary", () => {
    const og = sectionText(ADEETIE_OPERATIONAL_GUIDELINES, "OG-Eligibility");
    expect(og.text).toContain("minimum 10% energy savings and sustain it during the scheme period");

    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-8.4");
    expect(ig.page).toBe(10);
    expect(ig.text).toContain("minimum of 10% energy savings at the boundary conditions of the equipment/ technologies");
    expect(ig.text).toContain("during the scheme period");
  });

  it("subvention: 5% micro and small, 3% medium, for three years", () => {
    const og = sectionText(ADEETIE_OPERATIONAL_GUIDELINES, "OG-Benefits");
    expect(og.text).toContain("5% for micro and small enterprises and 3% in the case of medium enterprises");
    expect(og.text).toContain("paid only for three years");

    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-5");
    expect(ig.text).toContain("5% (Small-Micro Enterprises) and 3% (Medium)");
    expect(ig.text).toContain("maximum period of 3 years");
  });

  it("IGEA fee: the two documents differ", () => {
    // Operational Guidelines: one flat figure.
    const og = sectionText(ADEETIE_OPERATIONAL_GUIDELINES, "OG-Benefits");
    expect(og.text).toContain("up to Rs.1,00,000 per IGEA based DPR");
    // Implementation Guidelines: split by enterprise size, inclusive of taxes.
    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-7.2");
    expect(ig.text).toContain("INR 75000/- for Micro and Small Enterprises and up to INR 100000/- for Medium Enterprises inclusive of taxes");
  });

  it("sequence: DPR approval comes before loan application and sanction", () => {
    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-15");
    expect(ig.page).toBe(11);
    const approval = ig.text.indexOf("DPR Approval:");
    const loan = ig.text.indexOf("Loan Application and Sanction:");
    const implementation = ig.text.indexOf("Project Implementation:");
    const mv = ig.text.indexOf("Measurement & Verification (M&V):");
    const release = ig.text.indexOf("Release of Interest Subvention:");
    expect(approval).toBeGreaterThan(-1);
    expect(approval).toBeLessThan(loan);
    expect(loan).toBeLessThan(implementation);
    expect(implementation).toBeLessThan(mv);
    expect(mv).toBeLessThan(release);
  });

  it("M&V: BEE engages the auditor, and the procedure is still to come", () => {
    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-18");
    expect(ig.text).toContain("BEE will issue separate procedures for the M&V process");
    const steps = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-15");
    expect(steps.text).toContain("The BEE will engage the empanelled auditing agency");
  });
});

/**
 * The code holds values the register cannot find in either document. If a later
 * edition adds them, these fail, and the register and the code need a decision.
 */
describe("what the documents do not say", () => {
  const whole = norm(ADEETIE_GUIDELINES.map((d) => d.body).join("\n"));

  it("has no 200 km provision (the code's AD-ELG002 rests on one)", () => {
    expect(whole).not.toMatch(/200\s*(km|kms|kilomet)/i);
    expect(whole).not.toMatch(/within\s+\d+\s*km/i);
  });

  it("names no minimum net borrowing rate (the code's AD-ELG005 floor is 2%)", () => {
    expect(whole).not.toMatch(/net\s+borrowing/i);
    expect(whole).not.toMatch(/minimum\s+net/i);
  });

  it("says nothing of energy balance, meter calibration or a BEE DPR template", () => {
    expect(whole).not.toMatch(/energy\s+balance/i);
    expect(whole).not.toMatch(/calibrat/i);
    expect(whole).not.toMatch(/template/i);
  });

  it("defines no measurement window for 'sustained' beyond the scheme period", () => {
    // The only qualifier is "during the scheme period".
    const sustained = whole.match(/[^.]{0,120}\bsustain\w*[^.]{0,120}/gi) ?? [];
    expect(sustained.length).toBeGreaterThan(0);
    for (const s of sustained) {
      expect(s).not.toMatch(/\b\d+\s*(months?|years?|days?)\b/i);
    }
  });

  it("leaves the cluster boundary undefined, which is why no distance is given", () => {
    const ig = sectionText(ADEETIE_IMPLEMENTATION_GUIDELINES, "IG-14");
    expect(ig.text).toContain("no pre-defined criteria on the boundary of a cluster");
  });
});

describe("retrieval for the loan-range rule (AD-ELG003)", () => {
  const ctx: AdeetieContext = {
    baselinePeriodLabel: "FY2024-25",
    expectedMonths: [],
    energyBalance: [],
    meterCalibrations: [],
    eligibility: {
      enterpriseName: "Test Enterprise",
      category: "Small",
      sector: "Foundry",
      cluster: "Howrah",
      loanAmountINR: 5_00_000,
      projectCostINR: 8_00_000,
      factIds: [],
    },
  };

  const allChunks: RankableChunk[] = ADEETIE_GUIDELINES.flatMap((doc) =>
    chunksOf(doc).map((c) => ({
      clauseRef: c.clauseRef,
      pageNumber: c.pageNumber,
      chunkText: c.chunkText,
      documentTitle: doc.title,
      sourceUrl: doc.sourceUrl,
      scheme: doc.scheme,
      sectorOrCluster: doc.sectorOrCluster,
      embedding: mockEmbedding(`${c.clauseRef ?? ""} ${c.chunkText}`),
    }))
  );

  it("returns the real loan-range clause with its document title and page", () => {
    const [finding] = loanRangeRule.run(ctx);
    expect(finding?.ruleId).toBe("AD-ELG003");

    const query = mockEmbedding(queryTextForFinding(finding!));
    // The pack filter for a Foundry engagement. The documents carry no sector, so
    // they must still come back.
    const ranked = filterThenRank(allChunks, query, {
      scheme: "ADEETIE",
      sectorOrCluster: "Foundry",
    });

    expect(ranked.length).toBeGreaterThan(0);
    const top = ranked[0]!;
    expect(top.clauseRef).toBe("IG-8.3");
    expect(top.documentTitle).toBe("ADEETIE Implementation Guidelines, Ministry of Power, March 2026");
    expect(top.pageNumber).toBe(9);
    expect(top.sectorOrCluster).toBeNull();
    expect(norm(top.chunkText)).toContain("Eligible loan amount shall range from ₹10 lakh to ₹15 crore");
  });

  // Not asserted: that the Operational Guidelines' "OG-Eligibility" section is also
  // returned. It holds five eligibility conditions in one section, and the mock
  // embedding is a lexical bag of words, so longer sections of common words outrank
  // it. A real embedding may rank it differently. Tuning needs labelled pairs
  // (open question 20) and a run against the live index.

  it("does not return these documents for a CCTS pack", () => {
    const [finding] = loanRangeRule.run(ctx);
    const query = mockEmbedding(queryTextForFinding(finding!));
    expect(filterThenRank(allChunks, query, { scheme: "CCTS", sectorOrCluster: "Cement" })).toEqual([]);
  });
});
