import { describe, expect, it } from "vitest";
import { executeRun } from "../calc/run";
import { SEED_FACTS } from "../../fixtures/seed";
import type { ProvenancedFact } from "../calc/run";
import { fyMonths, reconciliationContextFromFacts, stockMovementsFromFacts } from "./fromFacts";
import { runRules } from "./rules";

function seedFacts(): ProvenancedFact[] {
  return SEED_FACTS.map((f) => ({
    id: f.id,
    field_path: f.field,
    value_json: f.value,
    unit: f.unit ?? null,
    document_id: f.documentId,
    page: f.page,
    bbox: f.bbox,
    source_text: f.sourceText,
  }));
}

/** One calorific value and one supplied process-CO2 figure, so the run gate can execute. The shared seed keeps both GCV and NCV. */
function runnable(facts: ProvenancedFact[]): ProvenancedFact[] {
  const cv = facts.filter((f) => f.field_path === "calorificValue");
  const keep = cv.find((f) => f.unit === "kcal/kg") ?? cv[0];
  return [
    ...facts.filter((f) => f.field_path !== "calorificValue"),
    ...(keep ? [keep] : []),
    {
      id: "fact-process-test",
      field_path: "process.calcinationEmissions",
      value_json: 1,
      unit: "tCO2e",
      document_id: "doc-lab",
      page: 1,
      bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.04 },
      source_text: "Test process CO2 so the required stream is bound. Not a clinker factor.",
    },
  ];
}

describe("fyMonths", () => {
  it("expands an Indian financial year to twelve ISO months", () => {
    expect(fyMonths("FY2025-26")).toEqual([
      "2025-04",
      "2025-05",
      "2025-06",
      "2025-07",
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
  });
});

describe("reconciliationContextFromFacts", () => {
  it("does not invent Aravalli stock, sampling, or monthly gaps", () => {
    const run = executeRun({
      engagementId: "eng-rjk-cem-fy2526",
      organizationId: "org-demo",
      packId: "CCTS-CEMENT-v1",
      packVersion: "1.0.0",
      complianceYear: "FY2025-26",
      geiTarget: 0.82,
      draftMode: true,
      facts: runnable(seedFacts()),
    });
    const ctx = reconciliationContextFromFacts({
      complianceYear: "FY2025-26",
      calc: run.result,
      facts: seedFacts(),
    });
    expect(ctx.stockMovements).toEqual([]);
    expect(ctx.samplingRecords).toEqual([]);
    expect(ctx.monthlySeries).toEqual({});
    // The cement pack prices grid power at the baseline-year factor (FY2023-24, Detailed Procedure 5(7)(vi)).
    expect(ctx.gridFactorVintageUsed).toBe("FY2023-24");

    const rules = runRules(ctx);
    expect(rules.findings.some((f) => f.ruleId === "MB001")).toBe(false);
    expect(rules.findings.some((f) => f.ruleId === "TS001")).toBe(false);
    expect(rules.findings.some((f) => f.ruleId === "SM001")).toBe(false);
    // No baseline year is recorded for this engagement, so the vintage is not checked.
    expect(rules.findings.some((f) => f.ruleId === "EF001")).toBe(false);
    const withBaseline = runRules(
      reconciliationContextFromFacts({
        complianceYear: "FY2025-26",
        baselineYear: "FY2023-24",
        calc: run.result,
        facts: seedFacts(),
      })
    );
    // The pack now prices grid power at FY2023-24, the baseline year, so the vintage matches.
    expect(withBaseline.findings.some((f) => f.ruleId === "EF001")).toBe(false);
    const otherBaseline = runRules(
      reconciliationContextFromFacts({
        complianceYear: "FY2025-26",
        baselineYear: "FY2022-23",
        calc: run.result,
        facts: seedFacts(),
      })
    );
    expect(otherBaseline.findings.some((f) => f.ruleId === "EF001")).toBe(true);
  });

  it("reads a lab certificate from this engagement's facts", () => {
    const facts = seedFacts();
    const run = executeRun({
      engagementId: "eng-rjk-cem-fy2526",
      organizationId: "org-demo",
      packId: "CCTS-CEMENT-v1",
      packVersion: "1.0.0",
      complianceYear: "FY2025-26",
      draftMode: true,
      facts: runnable(facts),
    });
    const ctx = reconciliationContextFromFacts({
      complianceYear: "FY2025-26",
      calc: run.result,
      facts,
    });
    expect(ctx.labCertificates).toHaveLength(1);
    expect(ctx.labCertificates[0]?.testDate).toBe("2025-08-15");
    expect(ctx.labCertificates[0]?.nablAccreditationNo).toBeUndefined();
    expect(runRules(ctx).findings.some((f) => f.ruleId === "LB001")).toBe(true);
  });

  it("records a monthly point only when a document carries a period date", () => {
    const facts = seedFacts();
    facts.push({
      id: "fact-elec-period",
      field_path: "billingPeriodStart",
      value_json: "2025-10-01",
      unit: null,
      document_id: "doc-elec",
      page: 1,
      bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.04 },
      source_text: "01-10-2025 to 31-10-2025",
    });
    const run = executeRun({
      engagementId: "eng-rjk-cem-fy2526",
      organizationId: "org-demo",
      packId: "CCTS-CEMENT-v1",
      packVersion: "1.0.0",
      complianceYear: "FY2025-26",
      draftMode: true,
      facts: runnable(facts),
    });
    const ctx = reconciliationContextFromFacts({
      complianceYear: "FY2025-26",
      calc: run.result,
      facts,
    });
    expect(ctx.monthlySeries["grid-ht"]?.map((p) => p.month)).toEqual(["2025-10"]);
    expect(runRules(ctx).findings.some((f) => f.ruleId === "TS001")).toBe(true);
  });
});

describe("stockMovementsFromFacts", () => {
  const fact = (id: string, field_path: string, value: number, unit = "t"): ProvenancedFact => ({
    id,
    field_path,
    value_json: value,
    unit,
    document_id: null,
    page: 1,
    bbox: { x: 0, y: 0, width: 0, height: 0 },
    source_text: "Verified annual roll-up",
  });

  it("builds a movement per fuel from the calendar stock facts, with moved out", () => {
    const moves = stockMovementsFromFacts([
      fact("o", "petcoke.openingStock", 2_000),
      fact("r", "petcoke.receipts", 50_000),
      fact("m", "petcoke.transferOut", 1_000),
      fact("c", "petcoke.closingStock", 3_000),
      fact("q", "petcoke.quantity", 48_000),
    ]);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      streamId: "Petcoke",
      openingStock: { value: 2_000, unit: "t" },
      purchases: { value: 50_000, unit: "t" },
      transferOut: { value: 1_000, unit: "t" },
      closingStock: { value: 3_000, unit: "t" },
      reportedConsumption: { value: 48_000, unit: "t" },
      factIds: ["o", "r", "m", "c", "q"],
    });
  });

  it("binds Indian coal consumption at the unprefixed quantity path", () => {
    const moves = stockMovementsFromFacts([
      fact("o", "coal.openingStock", 10),
      fact("r", "coal.receipts", 100),
      fact("c", "coal.closingStock", 20),
      fact("q", "quantity", 90),
    ]);
    expect(moves.map((m) => m.streamId)).toEqual(["Indian Coal"]);
    expect(moves[0]!.transferOut).toBeUndefined();
  });

  it("leaves a fuel out when a figure is missing, doubled or not a mass", () => {
    const base = [
      fact("o", "petcoke.openingStock", 1),
      fact("r", "petcoke.receipts", 1),
      fact("c", "petcoke.closingStock", 1),
    ];
    expect(stockMovementsFromFacts(base)).toEqual([]);
    expect(
      stockMovementsFromFacts([...base, fact("q", "petcoke.quantity", 1), fact("q2", "petcoke.quantity", 2)])
    ).toEqual([]);
    expect(stockMovementsFromFacts([...base, fact("q", "petcoke.quantity", 1, "kWh")])).toEqual([]);
  });
});
