import { describe, expect, it } from "vitest";
import { evaluateSampling, runStreamsFromResult, type SampleTestRow } from "./projection";
import { assessMateriality } from "../materiality/assess";
import { opinionGuidance } from "../opinion/opinion";
import { summariseControls } from "../controls/controls";

const t = (stream: string, item: string, reported: number | null, verified: number | null, result: SampleTestRow["result"], at = "2026-01-01T00:00:00Z"): SampleTestRow => ({
  stream_id: stream,
  item_ref: item,
  reported_value: reported,
  verified_value: verified,
  result,
  created_at: at,
});

const runStreams = runStreamsFromResult({
  streams: [
    { streamId: "kiln-coal", label: "Kiln coal", scope: 1, emissions: { value: 200_000_000 } },
    { streamId: "grid", label: "Grid electricity", scope: 2, emissions: { value: 15_000_000 } },
    { streamId: "export", label: "Exported electricity", scope: 1, emissions: { value: 1_000_000 }, deducted: true },
  ],
  production: { value: 494_000 },
});

describe("sampling projection (CCTS 6(8)(v), 6(13); ISO 14064-3 6.3.1)", () => {
  it("projects the net error ratio of the tested records onto the source's emissions", () => {
    const ev = evaluateSampling({
      planned: [{ streamId: "kiln-coal", label: "Kiln coal", sampleSize: 3, population: 12 }],
      tests: [t("kiln-coal", "Jan", 1000, 990, "differs"), t("kiln-coal", "Feb", 1000, 1000, "agrees"), t("kiln-coal", "Mar", 1000, 1000, "agrees")],
      runStreams,
    });
    // 10 over 3000 reported = 0.333...%, of 200,000 t.
    expect(ev.sources[0]).toMatchObject({ tested: 3, differing: 1, notFound: 0, category: "direct" });
    expect(ev.projected[0]!.magnitudeT).toBeCloseTo(666.667, 2);
    expect(ev.insufficientEvidence).toEqual([]);
  });

  it("uses the latest test of a record, reverses the sign of a deduction, and flags gaps", () => {
    const ev = evaluateSampling({
      planned: [
        { streamId: "export", label: "Exported electricity", sampleSize: 2, population: 12 },
        { streamId: "grid", label: "Grid electricity", sampleSize: 3, population: 12 },
      ],
      tests: [
        t("export", "Apr", 100, 100, "agrees", "2026-01-01T00:00:00Z"),
        t("export", "Apr", 100, 90, "differs", "2026-02-01T00:00:00Z"),
        t("export", "May", 100, 100, "agrees"),
        t("grid", "Jun", null, null, "not_found"),
      ],
      runStreams,
    });
    // Deduction overstated by 5% of 1,000 t: emissions understated by 50 t.
    expect(ev.projected).toEqual([expect.objectContaining({ streamId: "export", magnitudeT: -50 })]);
    expect(ev.insufficientEvidence).toEqual([
      "Grid electricity: 1 of 3 planned records tested.",
      "Grid electricity: 1 sampled record(s) could not be found in the source.",
    ]);
  });

  it("feeds projections into materiality and keeps an unmodified opinion closed while evidence is short", () => {
    const terms = { quantitativePct: 2, basis: "per_category" as const };
    const statement = { direct: 199_000, indirect: 15_000, deductions: 1_000, total: 213_000, output: 494_000 };
    const recalculation = { direct: 200_000, indirect: 15_000, deductions: 1_000, total: 214_000, output: 494_000, gei: 0.43 };
    const projected = [{ streamId: "grid", label: "Grid electricity", category: "indirect" as const, magnitudeT: 400, basis: "" }];
    const a = assessMateriality({ terms, statement, recalculation, findings: [], projected });
    // 400 t against 2% of 15,000 t = 300 t.
    expect(a.buckets.find((b) => b.bucket === "indirect")).toMatchObject({ misstatements: 400, exceeded: true });
    expect(opinionGuidance(a).suggested).toBe("modified");

    const short = assessMateriality({ terms, statement, recalculation, findings: [], insufficientEvidence: ["Kiln coal: 1 of 3 planned records tested."] });
    const g = opinionGuidance(short);
    expect(g.options.find((o) => o.type === "unmodified")?.allowed).toBe(false);
    expect(g.options.find((o) => o.type === "disclaimer")?.allowed).toBe(true);
  });

  it("takes the latest result per control and lists the planned controls not tested", () => {
    const s = summariseControls(
      [
        { control_key: "segregation_of_duties", result: "effective", note: "", created_at: "2026-01-01" },
        { control_key: "segregation_of_duties", result: "deviation", note: "Same clerk enters and approves.", created_at: "2026-02-01" },
      ],
      ["segregation_of_duties", "meter_calibration"]
    );
    expect(s.deviations).toEqual(["Segregation of duties"]);
    expect(s.untested).toEqual(["Meter calibration and maintenance"]);
  });
});
