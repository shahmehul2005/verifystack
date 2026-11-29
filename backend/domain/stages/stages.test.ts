import { describe, expect, it } from "vitest";
import { ADEETIE_STAGES, assertStageMove, initialStage, stageLabel, stagePhaseMismatch, StageError } from "./stages";
import { ADEETIE_PACKS } from "../packs/adeetie";
import { CCTS_CEMENT_V1 } from "../packs/ccts/cement";

/**
 * The ids the list held before it followed the official sequence. They are stored as
 * text on engagements and in stage events, so each must keep its id and its order
 * relative to the others. See ADR 0027.
 */
const LEGACY_IDS = ["EOI", "IGEA", "DPR_DRAFT", "DPR_REVIEW", "DPR_FINAL", "LOAN", "MV", "CLOSED"];

const IDS = ADEETIE_STAGES.map((s) => s.id);

describe("stage manager", () => {
  it("starts at the first stage and follows the official sequence in order", () => {
    expect(initialStage(ADEETIE_STAGES)).toBe("EOI");
    expect(IDS).toEqual([
      "EOI",
      "IGEA",
      "DPR_DRAFT",
      "DPR_REVIEW",
      "DPR_FINAL",
      "DPR_APPROVED",
      "LOAN",
      "IMPLEMENTATION",
      "MV",
      "MV_ACCEPTED",
      "SUBVENTION",
      "CLOSED",
    ]);
    expect(initialStage(undefined)).toBeNull();
  });

  it("moves forward one step and refuses to skip", () => {
    expect(assertStageMove(ADEETIE_STAGES, "EOI", "IGEA")).toBe("forward");
    expect(() => assertStageMove(ADEETIE_STAGES, "EOI", "DPR_DRAFT")).toThrow(/one step at a time/);
    expect(assertStageMove(ADEETIE_STAGES, null, "EOI")).toBe("forward");
  });

  it("needs a reason to move back", () => {
    expect(() => assertStageMove(ADEETIE_STAGES, "DPR_REVIEW", "DPR_DRAFT")).toThrow(/why/);
    expect(assertStageMove(ADEETIE_STAGES, "DPR_REVIEW", "DPR_DRAFT", "Reviewer asked for a revised cost estimate")).toBe("back");
  });

  it("treats closed as final and rejects unknown or repeated stages", () => {
    expect(() => assertStageMove(ADEETIE_STAGES, "CLOSED", "MV", "reopen please")).toThrow(/closed/);
    expect(() => assertStageMove(ADEETIE_STAGES, "EOI", "NOPE")).toThrow(StageError);
    expect(() => assertStageMove(ADEETIE_STAGES, "EOI", "EOI")).toThrow(/already/);
  });

  it("labels stages and hints at a stage/phase mismatch without enforcing it", () => {
    expect(stageLabel(ADEETIE_STAGES, "LOAN")).toBe("Loan");
    expect(stageLabel(ADEETIE_STAGES, null)).toBe("Not set");
    expect(stagePhaseMismatch(ADEETIE_STAGES, "MV", "IGEA")).toMatch(/Measurement and verification.*IGEA phase/);
    expect(stagePhaseMismatch(ADEETIE_STAGES, "DPR_REVIEW", "DPR")).toBeNull();
    expect(stagePhaseMismatch(ADEETIE_STAGES, "LOAN", "IGEA")).toBeNull();
  });
});

describe("ADEETIE stage list and the official sequence", () => {
  it("walks the whole journey one step at a time, with no stage skipped", () => {
    for (let i = 0; i < IDS.length - 1; i++) {
      expect(assertStageMove(ADEETIE_STAGES, IDS[i]!, IDS[i + 1]!)).toBe("forward");
    }
  });

  it("puts the committee's approval before the loan, as the guidelines do", () => {
    // Implementation Guidelines 15(d) then 15(e): DPR approval, then loan application and sanction.
    expect(IDS.indexOf("DPR_APPROVED")).toBeGreaterThan(IDS.indexOf("DPR_FINAL"));
    expect(IDS.indexOf("DPR_APPROVED")).toBeLessThan(IDS.indexOf("LOAN"));
    expect(() => assertStageMove(ADEETIE_STAGES, "DPR_FINAL", "LOAN")).toThrow(/Next is "DPR approved"/);
  });

  it("runs implementation after the loan, and M&V after implementation", () => {
    expect(assertStageMove(ADEETIE_STAGES, "LOAN", "IMPLEMENTATION")).toBe("forward");
    expect(() => assertStageMove(ADEETIE_STAGES, "LOAN", "MV")).toThrow(/Next is "Implementation"/);
    expect(assertStageMove(ADEETIE_STAGES, "IMPLEMENTATION", "MV")).toBe("forward");
  });

  it("releases the subvention only after the M&V report is accepted, and cannot close before it", () => {
    expect(assertStageMove(ADEETIE_STAGES, "MV", "MV_ACCEPTED")).toBe("forward");
    expect(assertStageMove(ADEETIE_STAGES, "MV_ACCEPTED", "SUBVENTION")).toBe("forward");
    expect(assertStageMove(ADEETIE_STAGES, "SUBVENTION", "CLOSED")).toBe("forward");
    expect(() => assertStageMove(ADEETIE_STAGES, "MV", "SUBVENTION")).toThrow(/Next is "M&V accepted"/);
    expect(() => assertStageMove(ADEETIE_STAGES, "MV", "CLOSED")).toThrow(/one step at a time/);
  });

  it("lets a stage move back past a new stage when given a reason", () => {
    expect(assertStageMove(ADEETIE_STAGES, "SUBVENTION", "MV", "M&V report was returned for changes")).toBe("back");
    expect(() => assertStageMove(ADEETIE_STAGES, "SUBVENTION", "MV")).toThrow(/why/);
  });
});

describe("stored stage ids stay valid (ADR 0027)", () => {
  it("keeps every id the list held before, in the same relative order", () => {
    for (const id of LEGACY_IDS) expect(IDS).toContain(id);
    expect(IDS.filter((id) => LEGACY_IDS.includes(id))).toEqual(LEGACY_IDS);
  });

  it("has unique ids that fit the API's 60-character limit", () => {
    expect(new Set(IDS).size).toBe(IDS.length);
    for (const id of IDS) {
      expect(id).toMatch(/^[A-Z][A-Z_]*$/);
      expect(id.length).toBeLessThanOrEqual(60);
    }
  });

  it("closes last, so a closed engagement stays closed", () => {
    expect(IDS[IDS.length - 1]).toBe("CLOSED");
  });

  it("gives a stored legacy stage a valid next step", () => {
    // An engagement already at one of these keeps working. Each moves to whatever now follows it.
    for (const id of LEGACY_IDS.slice(0, -1)) {
      const next = IDS[IDS.indexOf(id) + 1]!;
      expect(assertStageMove(ADEETIE_STAGES, id, next)).toBe("forward");
    }
    expect(() => assertStageMove(ADEETIE_STAGES, "CLOSED", "MV", "reopen")).toThrow(/closed/);
  });
});

describe("stage and phase", () => {
  const phased = ADEETIE_STAGES.filter((s) => s.phase);
  const order = ["IGEA", "DPR", "MV"];

  it("tags a phase only on the stages where the firm does the work", () => {
    expect(phased.map((s) => s.id)).toEqual(["IGEA", "DPR_DRAFT", "DPR_REVIEW", "DPR_FINAL", "MV"]);
    // Outcomes decided by others carry no phase.
    for (const id of ["DPR_APPROVED", "LOAN", "IMPLEMENTATION", "MV_ACCEPTED", "SUBVENTION"]) {
      expect(ADEETIE_STAGES.find((s) => s.id === id)?.phase).toBeUndefined();
    }
  });

  it("never lists a phase before an earlier one", () => {
    const seen = phased.map((s) => order.indexOf(s.phase!));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it("shows no mismatch hint on a stage that records someone else's decision", () => {
    // The firm can close its DPR pass, putting the engagement in the MV phase,
    // before the committee has approved. That must not read as a mismatch.
    for (const id of ["DPR_APPROVED", "IMPLEMENTATION", "MV_ACCEPTED", "SUBVENTION"]) {
      for (const phase of ["IGEA", "DPR", "MV"] as const) {
        expect(stagePhaseMismatch(ADEETIE_STAGES, id, phase)).toBeNull();
      }
    }
  });
});

describe("the list reaches the packs", () => {
  it("is carried, in full, by every ADEETIE pack", () => {
    expect(ADEETIE_PACKS.length).toBe(14);
    for (const pack of ADEETIE_PACKS) {
      expect(pack.stages?.map((s) => s.id)).toEqual(IDS);
      expect(pack.stages?.map((s) => s.label)).toEqual(ADEETIE_STAGES.map((s) => s.label));
    }
  });

  it("gives each pack its own copy, so a caller cannot change the shared list", () => {
    const a = ADEETIE_PACKS[0]!.stages!;
    expect(a).not.toBe(ADEETIE_STAGES);
    expect(a[0]).not.toBe(ADEETIE_STAGES[0]);
  });

  it("leaves CCTS without a stage list, since its annual cycle is not defined", () => {
    expect(CCTS_CEMENT_V1.stages).toBeUndefined();
  });
});
