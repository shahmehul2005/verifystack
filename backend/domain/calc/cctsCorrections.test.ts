import { describe, expect, it } from "vitest";
import { assessRunReadiness, executeRun, mapFactsToCalcInput, type ProvenancedFact } from "./run";
import { calculate, CalcError, type CalcInput } from "./engine";
import { buildFactorSet } from "../factors";
import { loadPack } from "../packs";
import { qty } from "../units";
import { calcFactFor, getStreamDefinition } from "../calendar";
import { assessPlan, planApprovalBlockers, planOptionsForScheme, type PlanContent } from "../planning/plan";

/**
 * Regression tests for the calculation faults found when a real cement plant's 2024-25 figures were run
 * through the cement pack (docs/product/ccts-workflow-alignment.md, section 1, C1 to C5).
 */

function f(id: string, path: string, value: number, unit: string): ProvenancedFact {
  return {
    id,
    field_path: path,
    value_json: value,
    unit,
    document_id: "doc-plant",
    page: 1,
    bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.03 },
    source_text: `${value} ${unit}`,
  };
}

const run = {
  engagementId: "eng-cement",
  organizationId: "org",
  packId: "CCTS-CEMENT-v1",
  packVersion: "1.0.0",
  complianceYear: "FY2025-26",
  draftMode: true,
} as const;

/** The smallest cement fact set that runs: kiln coal, grid, calcination, production. */
const base = (): ProvenancedFact[] => [
  f("coal-q", "quantity", 30_000, "t"),
  f("coal-cv", "calorificValue", 5_500, "kcal/kg"),
  f("grid", "activeEnergy", 20_000_000, "kWh"),
  f("calc", "process.calcinationEmissions", 240_000, "tCO2e"),
  f("prod", "production", 500_000, "t"),
];

describe("C1, C2: exported electricity is subtracted, in kWh, never added as tCO2e", () => {
  it("deducts exported kWh at the grid factor when no generation factor is supplied, and warns", () => {
    const withExport = executeRun({ ...run, facts: [...base(), f("exp", "exportedElectricity.activeEnergy", 100_000, "kWh")] });
    const without = executeRun({ ...run, facts: base() });
    const stream = withExport.result.streams.find((s) => s.streamId === "power-export")!;
    expect(stream.deducted).toBe(true);
    // 100 MWh x 0.727 t/MWh (CEA FY2023-24, the baseline-year factor, unverified) = 72.7 t
    expect(stream.emissions.value).toBeCloseTo(72_700, 1);
    expect(withExport.result.deductions.value).toBeCloseTo(72_700, 1);
    expect(withExport.result.totalEmissions.value).toBeCloseTo(without.result.totalEmissions.value - 72_700, 1);
    expect(withExport.result.gei).toBeLessThan(without.result.gei);
    expect(withExport.result.warnings.join(" ")).toMatch(/grid factor overstates the deduction/);
  });

  it("uses the factor of own generation when it is supplied (5(16)(ii))", () => {
    const r = executeRun({
      ...run,
      facts: [
        ...base(),
        f("exp", "exportedElectricity.activeEnergy", 100, "MWh"),
        f("exp-ef", "exportedElectricity.generationFactor", 0, "tCO2e/MWh"),
      ],
    });
    const stream = r.result.streams.find((s) => s.streamId === "power-export")!;
    expect(stream.emissions.value).toBe(0);
    expect(stream.derivation).toMatch(/5\(16\)\(ii\)/);
    expect(r.result.warnings.join(" ")).not.toMatch(/overstates the deduction/);
  });

  it("stops a run that still has a fact at the retired tCO2e export path", () => {
    const facts = [...base(), f("old", "process.exportedPowerDeduction", 100_000, "kWh")];
    const pack = loadPack("CCTS-CEMENT-v1");
    const ready = assessRunReadiness(pack, facts, { draftMode: true, complianceYear: "FY2025-26" });
    expect(ready.canRun).toBe(false);
    expect(ready.blockers.join(" ")).toMatch(/process\.exportedPowerDeduction", which this pack no longer reads/);
    expect(() => executeRun({ ...run, facts })).toThrow(/no longer reads/);
  });

  it("refuses kWh at an input that takes tCO2e instead of relabelling it", () => {
    const facts = base().map((x) => (x.id === "calc" ? { ...x, value_json: 100_000, unit: "kWh" } : x));
    expect(() => executeRun({ ...run, facts })).toThrow(/recorded in kWh \(energy\), but this input takes tCO2e, kgCO2e/);
  });
});

describe("C3: natural gas metered by volume", () => {
  it("prices SCM with a per-SCM calorific value, not as kilograms", () => {
    const r = executeRun({
      ...run,
      facts: [...base(), f("ng-q", "naturalGas.quantity", 1_500_000, "SCM"), f("ng-cv", "naturalGas.calorificValue", 8_500, "kcal/SCM")],
    });
    const ng = r.result.streams.find((s) => s.streamId === "natural-gas")!;
    // 8500 kcal/SCM x 4.1868 kJ/kcal = 35.5878 MJ/m3; x 0.9 (GCV to NCV, gas) = 32.02902; x 1.5e6 m3
    // = 48,043,530 MJ; x 0.0561 kg/MJ = 2,695,242 kg
    expect(ng.emissions.value).toBeCloseTo(2_695_242.0, 0);
    expect(ng.derivation).toMatch(/1500000 m3 x/);
  });

  it("commits a 'Million SCM' calendar roll-up as SCM", () => {
    const stream = getStreamDefinition("natural_gas_quantity")!;
    expect(calcFactFor(stream, 1.5)).toEqual({ value: 1_500_000, unit: "SCM" });
    expect(calcFactFor(getStreamDefinition("coal_quantity")!, 10)).toEqual({ value: 10, unit: "t" });
  });
});

describe("C4: imported coal and diesel are counted", () => {
  it("binds imported coal as its own kiln stream", () => {
    const r = executeRun({
      ...run,
      facts: [...base(), f("ic-q", "importedCoal.quantity", 40_000, "t"), f("ic-cv", "importedCoal.calorificValue", 6_000, "kcal/kg")],
    });
    const ic = r.result.streams.find((s) => s.streamId === "coal-imported-kiln")!;
    // 40,000,000 kg x 6000 kcal/kg x 0.0041868 x 0.95 = 954,590,400 MJ; x 0.0961 kg/MJ
    expect(ic.emissions.value / 1000).toBeCloseTo(91_736.1, 0);
  });

  it("converts diesel in kL with a density, and refuses it without one", () => {
    const hsd = [f("h-q", "hsd.quantity", 2, "kL"), f("h-cv", "hsd.calorificValue", 10_700, "kcal/kg")];
    const pack = loadPack("CCTS-CEMENT-v1");
    const ready = assessRunReadiness(pack, [...base(), ...hsd], { draftMode: true, complianceYear: "FY2025-26" });
    expect(ready.canRun).toBe(false);
    expect(ready.blockers.join(" ")).toMatch(/no density at "hsd.density"/);
    expect(() => executeRun({ ...run, facts: [...base(), ...hsd] })).toThrow(/No density is assumed/);

    const r = executeRun({ ...run, facts: [...base(), ...hsd, f("h-d", "hsd.density", 0.83, "kg/L")] });
    const d = r.result.streams.find((s) => s.streamId === "hsd")!;
    // 2 m3 x 830 kg/m3 = 1660 kg; x 10700 x 0.0041868 x 0.95 = 70,647.6 MJ; x 0.0741 = 5,235.0 kg
    expect(d.emissions.value).toBeCloseTo(5_235.0, 0);
    expect(d.provenance.factIds).toContain("h-d");
  });
});

describe("engine: metering pairs", () => {
  const factors = buildFactorSet();
  const input = (over: Partial<CalcInput["streams"][number]>): CalcInput => ({
    engagementId: "e",
    complianceYear: "FY2025-26",
    sector: "test",
    allowUnverifiedFactors: true,
    production: { quantity: qty(1, "t"), productUnitLabel: "t", provenance: { factIds: ["p"] } },
    streams: [
      {
        kind: "fuel_combustion",
        streamId: "x",
        label: "x",
        emissionFactorId: "ef_diesel",
        emissionFactorVintage: "IPCC2006",
        quantity: qty(1, "kL"),
        calorificValue: qty(10_000, "kcal/kg"),
        calorificBasis: "NCV",
        phase: "liquid",
        provenance: { factIds: ["a"] },
        ...over,
      } as CalcInput["streams"][number],
    ],
  });

  it("refuses a volume with a per-mass value and no density", () => {
    expect(() => calculate(input({}), factors)).toThrow(CalcError);
  });

  it("refuses a mass with a per-volume value", () => {
    expect(() => calculate(input({ quantity: qty(1, "t"), calorificValue: qty(8_800, "kcal/L") } as never), factors)).toThrow(
      /cannot be combined/
    );
  });

  it("keeps the mass-path derivation text unchanged", () => {
    const r = calculate(input({ quantity: qty(1, "t") } as never), factors);
    expect(r.streams[0]!.derivation).toMatch(/^1000 kg x 41\.868 MJ\/kg = 41868 MJ; /);
  });
});

describe("CCTS site visit is mandatory (published Detailed Procedure 6(9))", () => {
  const plan: PlanContent = {
    factors: [
      { key: "entity_history", rating: "low", rationale: "Clean record" },
      { key: "data_source", rating: "low", rationale: "Metered" },
      { key: "process_complexity", rating: "low", rationale: "One kiln" },
      { key: "boundary_clarity", rating: "low", rationale: "Clear fence" },
      { key: "management_controls", rating: "low", rationale: "Documented" },
      { key: "prior_findings", rating: "low", rationale: "None open" },
    ],
    visits: [],
    siteVisitWaiverReason: "Remote review of metered data is enough here",
  };

  it("blocks approval with no visit even when a waiver is written", () => {
    const opts = planOptionsForScheme("CCTS");
    expect(assessPlan(plan, [], opts).siteVisitGap).toBe(true);
    expect(planApprovalBlockers(plan, [], opts).join(" ")).toMatch(/site visit is required .*cannot be waived/);
  });

  it("passes the visit check once a visit is planned", () => {
    const opts = planOptionsForScheme("CCTS");
    const planned = { ...plan, visits: [{ id: "v1", plannedFor: "2026-07-02", location: "Plant site", scope: "Kiln, fuel yard, lab, meters" }] };
    // The other CCTS 6(8) parts are tested in planning/sources.test.ts.
    expect(planApprovalBlockers(planned, [], opts).filter((b) => /site visit/i.test(b))).toEqual([]);
  });

  it("leaves other schemes on the risk-based recommendation", () => {
    expect(planApprovalBlockers(plan, [], planOptionsForScheme("ADEETIE"))).toEqual([]);
  });
});

describe("mapping", () => {
  it("does not take a fact the pack does not bind", () => {
    const input = mapFactsToCalcInput(loadPack("CCTS-CEMENT-v1"), {
      engagementId: "e",
      complianceYear: "FY2025-26",
      draftMode: true,
      facts: [...base(), f("clk", "clinker.production", 450_000, "t")],
    });
    expect(input.streams.map((s) => s.streamId)).not.toContain("clinker.production");
  });
});
