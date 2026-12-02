import { describe, expect, it } from "vitest";
import { classifyFinding, defaultClassification, type ClassifiableFinding } from "../findings/classify";
import { assessMateriality, recalculationFromRun, statementFromDeclared, STATEMENT_PATHS } from "./assess";
import { assessmentHash, draftConclusion, evaluateOpinionState, opinionGuidance, assertOpinionAllowed } from "../opinion/opinion";

const finding = (over: Partial<ClassifiableFinding> & { id: string; rule_id: string }): ClassifiableFinding => ({
  title: over.rule_id,
  severity: "warn",
  state: "open",
  magnitude: null,
  ...over,
});

const recalc = { direct: 300_000, indirect: 15_000, deductions: 0, total: 315_000, output: 494_000, gei: 0.6377 };
const statement = { direct: 300_000, indirect: 15_000, deductions: 0, total: 315_000, output: 494_000 };
const terms = { quantitativePct: 2, basis: "total" as const };

describe("finding classification", () => {
  it("defaults rule and desk findings to a kind and a category", () => {
    expect(defaultClassification("MB001")).toMatchObject({ kind: "misstatement", category: "direct" });
    expect(defaultClassification("TS001").kind).toBe("scope_limitation");
    expect(defaultClassification("DESK-cov_grid").kind).toBe("scope_limitation");
    expect(defaultClassification("DESK-sheet2_grid_tie")).toMatchObject({ kind: "misstatement", category: "indirect" });
    expect(defaultClassification("DESK-form1_eq_product").category).toBe("output");
    expect(defaultClassification("SOMETHING-NEW").kind).toBe("observation");
  });

  it("lets a verifier override, reads tCO2e magnitudes only, and drops closed or corrected findings", () => {
    const f = classifyFinding(finding({ id: "a", rule_id: "CV001", finding_kind: "misstatement", emission_category: "direct", magnitude_tco2e: -120 }));
    expect(f).toMatchObject({ kind: "misstatement", magnitudeT: -120, signed: true, source: "verifier", open: true });
    expect(classifyFinding(finding({ id: "b", rule_id: "MB001", magnitude: { value: 50, unit: "t" } })).magnitudeT).toBeNull();
    expect(classifyFinding(finding({ id: "c", rule_id: "MB001", magnitude: { value: 5000, unit: "kgCO2e" } })).magnitudeT).toBe(5);
    expect(classifyFinding(finding({ id: "d", rule_id: "MB001", state: "closed" })).open).toBe(false);
    expect(classifyFinding(finding({ id: "e", rule_id: "MB001", corrected: true })).open).toBe(false);
  });
});

describe("materiality assessment (ISO 14064-3 6.3.1, CCTS 6(12))", () => {
  it("passes a statement that matches the recalculation with no open findings", () => {
    const a = assessMateriality({ terms, statement, recalculation: recalc, findings: [] });
    expect(a.ready).toBe(true);
    expect(a.buckets).toEqual([
      { bucket: "total", base: 315_000, threshold: 6_300, misstatements: 0, recalculationDifference: 0, exceeded: false },
    ]);
    expect(opinionGuidance(a).suggested).toBe("unmodified");
  });

  it("fails on a recalculation difference above 2% of the reported total", () => {
    const a = assessMateriality({ terms, statement: { ...statement, total: 325_000, direct: 310_000 }, recalculation: recalc, findings: [] });
    expect(a.buckets[0]).toMatchObject({ threshold: 6_500, recalculationDifference: 10_000, exceeded: true });
    const g = opinionGuidance(a);
    expect(g.options.find((o) => o.type === "unmodified")?.allowed).toBe(false);
    expect(g.suggested).toBe("modified");
  });

  it("nets signed misstatements within a category, never across categories, and adds unsigned ones", () => {
    const findings = [
      finding({ id: "1", rule_id: "MB001", finding_kind: "misstatement", emission_category: "direct", magnitude_tco2e: 4_000 }),
      finding({ id: "2", rule_id: "MB001", finding_kind: "misstatement", emission_category: "direct", magnitude_tco2e: -3_000 }),
      finding({ id: "3", rule_id: "DESK-sheet2_grid_tie", magnitude: { value: 1_500, unit: "tCO2e" } }),
    ].map(classifyFinding);
    const total = assessMateriality({ terms, statement, recalculation: recalc, findings });
    // direct nets to 1,000; indirect 1,500 does not offset it.
    expect(total.buckets[0]!.misstatements).toBe(2_500);
    const perCat = assessMateriality({ terms: { quantitativePct: 2, basis: "per_category" }, statement, recalculation: recalc, findings });
    // The total is still tested, and passes; the indirect category on its own does not.
    expect(perCat.buckets.map((b) => [b.bucket, b.threshold, b.misstatements, b.exceeded])).toEqual([
      ["total", 6_300, 2_500, false],
      ["direct", 6_000, 1_000, false],
      ["indirect", 300, 1_500, true],
    ]);
    expect(total.quantitativeExceeded).toBe(false);
    expect(perCat.quantitativeExceeded).toBe(true);
  });

  it("tests a recalculation difference in each category, not only the total", () => {
    // Direct over-reported by 1,000 and indirect under-reported by 1,000: the total matches.
    const offsetting = { ...statement, direct: 301_000, indirect: 14_000 };
    const a = assessMateriality({ terms: { quantitativePct: 2, basis: "per_category" }, statement: offsetting, recalculation: recalc, findings: [] });
    expect(a.buckets.map((b) => [b.bucket, b.recalculationDifference, b.exceeded])).toEqual([
      ["total", 0, false],
      ["direct", 1_000, false],
      ["indirect", 1_000, true],
    ]);
  });

  it("defaults new terms to checking each category", async () => {
    const { defaultTerms } = await import("../engagements/terms");
    expect(defaultTerms({ scheme: "CCTS", client_name: "Example", compliance_year: "FY2025-26" }).materiality).toMatchObject({
      quantitativePct: 2,
      basis: "per_category",
    });
  });

  it("is not ready without a statement and suggests a disclaimer", () => {
    const a = assessMateriality({ terms, statement: null, recalculation: recalc, findings: [] });
    expect(a.ready).toBe(false);
    expect(a.baseSource).toBe("recalculation");
    expect(opinionGuidance(a).suggested).toBe("disclaimer");
  });

  it("keeps unmodified closed while a scope limitation or an unsized misstatement is open", () => {
    const sl = assessMateriality({ terms, statement, recalculation: recalc, findings: [classifyFinding(finding({ id: "s", rule_id: "TS001" }))] });
    expect(opinionGuidance(sl).options.find((o) => o.type === "unmodified")?.allowed).toBe(false);
    expect(opinionGuidance(sl).options.find((o) => o.type === "disclaimer")?.allowed).toBe(true);
    const unsized = assessMateriality({ terms, statement, recalculation: recalc, findings: [classifyFinding(finding({ id: "u", rule_id: "MB001" }))] });
    expect(unsized.unquantifiedMisstatements).toHaveLength(1);
    expect(opinionGuidance(unsized).options.find((o) => o.type === "unmodified")?.allowed).toBe(false);
  });

  it("reads the statement from declared values and refuses units it cannot read", () => {
    const notes: string[] = [];
    const s = statementFromDeclared(
      [
        { field_path: STATEMENT_PATHS.total, value_json: "315,000", unit: "tCO2e" },
        { field_path: STATEMENT_PATHS.direct, value_json: 300_000_000, unit: "kgCO2e" },
        { field_path: STATEMENT_PATHS.output, value_json: 494, unit: "Lakh t" },
      ],
      notes
    );
    expect(s).toMatchObject({ total: 315_000, direct: 300_000, output: null });
    expect(notes[0]).toMatch(/statement.output/);
  });

  it("reads a stored run, including one from before deductions existed", () => {
    expect(recalculationFromRun({ scope1: { value: 1e6 }, scope2: { value: 2e5 }, totalEmissions: { value: 1.2e6 }, production: { value: 10 }, gei: 120 })).toEqual({
      direct: 1000,
      indirect: 200,
      deductions: 0,
      total: 1200,
      output: 10,
      gei: 120,
    });
    expect(recalculationFromRun(null)).toBeNull();
  });
});

describe("opinion (ISO 14064-3 6.3.2, 9)", () => {
  const a = assessMateriality({ terms, statement, recalculation: recalc, findings: [] });
  const g = opinionGuidance(a);

  it("refuses adverse with nothing wrong and a non-unmodified opinion without reasons", () => {
    expect(() => assertOpinionAllowed({ type: "adverse", reasons: "x".repeat(40), conclusion: "c".repeat(40) }, g)).toThrow(/not open/);
    expect(() => assertOpinionAllowed({ type: "modified", reasons: "short", conclusion: "c".repeat(40) }, g)).toThrow(/reasons/);
    expect(() => assertOpinionAllowed({ type: "unmodified", reasons: "", conclusion: "c".repeat(40) }, g)).not.toThrow();
  });

  it("goes stale when the assessment changes, and the hash ignores finding order", () => {
    const h = assessmentHash(a, { runInputHash: "run1", termsHash: "t1" });
    const state = evaluateOpinionState({ required: true, latest: { opinion_type: "unmodified", assessment_hash: h }, currentAssessmentHash: h, guidance: g });
    expect(state.status).toBe("current");
    const changed = assessmentHash(a, { runInputHash: "run2", termsHash: "t1" });
    expect(evaluateOpinionState({ required: true, latest: { opinion_type: "unmodified", assessment_hash: h }, currentAssessmentHash: changed, guidance: g }).status).toBe("stale");
    const f1 = classifyFinding(finding({ id: "1", rule_id: "TS001" }));
    const f2 = classifyFinding(finding({ id: "2", rule_id: "TS001" }));
    const x = assessMateriality({ terms, statement, recalculation: recalc, findings: [f1, f2] });
    const y = assessMateriality({ terms, statement, recalculation: recalc, findings: [f2, f1] });
    expect(assessmentHash(x, { runInputHash: null, termsHash: null })).toBe(assessmentHash(y, { runInputHash: null, termsHash: null }));
  });

  it("marks an unmodified opinion invalid once the record no longer supports it", () => {
    const worse = assessMateriality({ terms, statement, recalculation: recalc, findings: [classifyFinding(finding({ id: "s", rule_id: "TS001" }))] });
    const h = assessmentHash(worse, { runInputHash: null, termsHash: null });
    expect(
      evaluateOpinionState({ required: true, latest: { opinion_type: "unmodified", assessment_hash: h }, currentAssessmentHash: h, guidance: opinionGuidance(worse) }).status
    ).toBe("invalid");
  });

  it("drafts wording from the terms, negatively for limited assurance", () => {
    const base = { responsibleParty: "Example Cement Ltd", period: "FY2025-26", criteria: ["CCTS Detailed Procedure"] };
    expect(draftConclusion({ ...base, type: "unmodified", levelOfAssurance: "reasonable" })).toMatch(/^In our opinion, the GHG statement of Example Cement Ltd/);
    expect(draftConclusion({ ...base, type: "unmodified", levelOfAssurance: "limited" })).toMatch(/nothing has come to our attention/);
    expect(draftConclusion({ ...base, type: "disclaimer", levelOfAssurance: "reasonable" })).toMatch(/do not express one/);
  });
});
