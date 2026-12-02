import { describe, expect, it } from "vitest";
import {
  EngagementTermsSchema,
  defaultTerms,
  evaluateTerms,
  evaluateTermsState,
  periodOfComplianceYear,
  termsContentHash,
} from "./terms";

const engagement = { scheme: "CCTS", client_name: "Example Cement Ltd", plant_name: "Unit 1", compliance_year: "FY2025-26" };

describe("engagement terms (ISO 14064-3 5.1)", () => {
  it("prefills CCTS terms that pass the schema and the programme rules", () => {
    const t = defaultTerms(engagement);
    expect(EngagementTermsSchema.safeParse(t).success).toBe(true);
    expect(t.levelOfAssurance).toBe("reasonable");
    expect(t.materiality.quantitativePct).toBe(2);
    expect(t.scope.periodStart).toBe("2025-04-01");
    expect(t.scope.periodEnd).toBe("2026-03-31");
    expect(evaluateTerms(t, "CCTS")).toEqual({ outcome: "complete", blockers: [] });
  });

  it("blocks looser terms than CCTS allows", () => {
    const t = defaultTerms(engagement);
    const loose = {
      ...t,
      levelOfAssurance: "limited" as const,
      engagementType: "agreed_upon_procedures" as const,
      materiality: { ...t.materiality, quantitativePct: 5 },
      scope: { ...t.scope, ghgs: ["PFCs" as const] },
    };
    const codes = evaluateTerms(loose, "CCTS").blockers.map((b) => b.code).sort();
    expect(codes).toEqual(["engagement_type", "ghgs", "level_of_assurance", "materiality"]);
    // Another scheme does not impose CCTS rules.
    expect(evaluateTerms(loose, "ADEETIE").outcome).toBe("complete");
  });

  it("blocks a period that ends before it starts", () => {
    const t = defaultTerms(engagement);
    expect(evaluateTerms({ ...t, scope: { ...t.scope, periodEnd: "2025-01-01" } }, "CCTS").blockers[0]?.code).toBe("period_order");
  });

  it("hashes the same terms the same way whatever the key order", () => {
    const t = defaultTerms(engagement);
    const { materiality, ...rest } = t;
    const reordered = JSON.parse(JSON.stringify({ materiality, ...rest }));
    expect(termsContentHash(reordered)).toBe(termsContentHash(t));
  });

  it("holds CCTS sign-off until complete terms are recorded, and never holds other schemes", () => {
    expect(evaluateTermsState({ required: true, latest: null }).blocks).toBe(true);
    expect(evaluateTermsState({ required: true, latest: { outcome: "blocked" } }).blocks).toBe(true);
    expect(evaluateTermsState({ required: true, latest: { outcome: "complete" } }).blocks).toBe(false);
    expect(evaluateTermsState({ required: false, latest: null }).blocks).toBe(false);
  });

  it("reads a financial-year label and refuses anything else", () => {
    expect(periodOfComplianceYear("2024-25")).toEqual({ start: "2024-04-01", end: "2025-03-31" });
    expect(periodOfComplianceYear("next year")).toBeNull();
  });
});
