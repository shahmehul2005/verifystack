import { describe, expect, it } from "vitest";
import { assessSources, combinedRisk, planApprovalBlockers, planOptionsForScheme, sampleSizeFor, type PlanContent, type SourcePlan } from "./plan";
import { readinessMissing } from "./readiness";
import { conductBlockers } from "../communications/communications";

const source = (over: Partial<SourcePlan> = {}): SourcePlan => ({
  streamId: "kiln-coal",
  label: "Kiln coal",
  inherentRisk: "medium",
  controlRisk: "medium",
  rationale: "Manual weighbridge entries",
  population: { description: "daily DPR entry", count: 365 },
  selection: "random",
  ...over,
});

const visit = { id: "v1", plannedFor: "2026-05-01", location: "Plant", scope: "Weighbridge and lab" };
const ccts: PlanContent = {
  factors: [
    { key: "entity_history", rating: "low", rationale: "Repeat client" },
    { key: "data_source", rating: "low", rationale: "Metered" },
    { key: "process_complexity", rating: "low", rationale: "One kiln" },
    { key: "boundary_clarity", rating: "low", rationale: "Clear" },
    { key: "management_controls", rating: "low", rationale: "Documented" },
    { key: "prior_findings", rating: "low", rationale: "None open" },
  ],
  visits: [visit],
  sources: [source()],
  activities: [{ id: "a1", description: "Vouch coal receipts" }],
  interviews: [{ id: "i1", role: "Lab chemist", topic: "GCV sampling" }],
  controlsToTest: ["lab_competence"],
};

describe("risk and sampling per source (ISO 14064-3 4.4.1, A.2.4.6; firm policy sizes)", () => {
  it("combines inherent and control risk", () => {
    expect(combinedRisk("low", "low")).toBe("low");
    expect(combinedRisk("low", "medium")).toBe("low");
    expect(combinedRisk("high", "low")).toBe("medium");
    expect(combinedRisk("high", "medium")).toBe("high");
  });

  it("sizes the sample from the combined risk, with a floor of three and a reasoned override", () => {
    expect(sampleSizeFor(source()).size).toBe(Math.ceil(365 * 0.2));
    expect(sampleSizeFor(source({ population: { description: "monthly invoice", count: 12 }, inherentRisk: "low", controlRisk: "low" })).size).toBe(3);
    expect(sampleSizeFor(source({ population: { description: "x", count: 2 } })).size).toBe(2);
    expect(sampleSizeFor(source({ sampleSizeOverride: { size: 30, reason: "Two weighbridges, 15 each" } }))).toEqual({ size: 30, source: "override" });
    expect(assessSources(ccts)[0]).toMatchObject({ combined: "medium", sampleSize: 73, sizeSource: "policy" });
  });
});

describe("plan approval under CCTS 6(5)-(8)", () => {
  const opts = planOptionsForScheme("CCTS");

  it("approves a plan with its parts, a team, the entity's information and every stream sampled", () => {
    expect(planApprovalBlockers(ccts, [], opts, { teamComplete: true, readinessMissing: [], runStreams: [{ streamId: "kiln-coal", label: "Kiln coal" }] })).toEqual([]);
  });

  it("lists what is missing", () => {
    const b = planApprovalBlockers(
      { ...ccts, activities: [], interviews: [], controlsToTest: [], sources: [source({ selection: "judgemental" })] },
      [],
      opts,
      { teamComplete: false, readinessMissing: ["Approved monitoring plan"], runStreams: [{ streamId: "grid", label: "Grid electricity" }], priorApproved: true }
    ).join(" ");
    for (const s of ["6(8)(ii)", "6(8)(vii)", "6(8)(viii)", "6(7)", "6(5)", "judgemental", "Grid electricity", "4.4.2"]) expect(b).toContain(s);
  });

  it("asks nothing extra of other schemes except a reason for revising an approved plan", () => {
    const plain: PlanContent = { ...ccts, sources: [], activities: [], interviews: [], controlsToTest: [] };
    expect(planApprovalBlockers(plain, [], planOptionsForScheme("ADEETIE"), {})).toEqual([]);
    expect(planApprovalBlockers(plain, [], planOptionsForScheme("ADEETIE"), { priorApproved: true })[0]).toMatch(/4\.4\.2/);
  });

  it("reads readiness from the pack's slots and the statement", () => {
    const slots = [
      { id: "monitoring_plan", label: "Approved monitoring plan", gate: "submission" as const, readiness: true, accepts: "", basis: "" },
      { id: "coal_quality", label: "Coal quality", gate: "run" as const, accepts: "", basis: "" },
    ];
    expect(readinessMissing({ slots, assignedSlots: [], statement: { recorded: false, hasSource: false } })).toEqual([
      "the entity's reported GHG statement (initial version)",
      "Approved monitoring plan",
    ]);
    expect(readinessMissing({ slots, assignedSlots: ["monitoring_plan"], statement: { recorded: true, hasSource: true } })).toEqual([]);
  });

  it("needs the team notice and a completed visit before CCTS sign-off", () => {
    expect(conductBlockers({ scheme: "CCTS", communications: [], visits: [{ status: "planned" }] })).toHaveLength(2);
    expect(
      conductBlockers({ scheme: "CCTS", communications: [{ kind: "team_notified", occurred_on: "2026-04-01" }], visits: [{ status: "completed" }] })
    ).toEqual([]);
    expect(conductBlockers({ scheme: "ADEETIE", communications: [], visits: [] })).toEqual([]);
  });
});
