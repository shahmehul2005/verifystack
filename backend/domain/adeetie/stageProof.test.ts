import { describe, expect, it } from "vitest";
import { ADEETIE_STAGES } from "../stages/stages";
import { ADEETIE_STAGE_PROOF, checkStageEntry, describeProof, proofFor } from "./stageProof";
import { latestStanding, OUTCOMES_BY_TYPE, type OutcomeType } from "./outcomes";

let n = 0;
function rec(
  record_type: OutcomeType,
  outcome: string,
  over: Partial<{ occurred_on: string; created_at: string; supersedes_id: string | null; id: string }> = {}
) {
  n += 1;
  return {
    id: over.id ?? `r${n}`,
    record_type,
    outcome,
    supersedes_id: over.supersedes_id ?? null,
    occurred_on: over.occurred_on ?? "2027-01-10",
    created_at: over.created_at ?? `2027-01-10T10:00:${String(n % 60).padStart(2, "0")}Z`,
  };
}

describe("which stages need proof", () => {
  it("covers the stages that record another party's decision, and no others", () => {
    expect(Object.keys(ADEETIE_STAGE_PROOF).sort()).toEqual(
      ["DPR_APPROVED", "IMPLEMENTATION", "MV", "MV_ACCEPTED", "SUBVENTION"].sort()
    );
  });

  it("never asks for proof on the firm's own stages or on Closed", () => {
    for (const id of ["EOI", "IGEA", "DPR_DRAFT", "DPR_REVIEW", "DPR_FINAL", "LOAN", "CLOSED"]) {
      expect(proofFor(id), id).toBeNull();
      expect(checkStageEntry(id, [])).toEqual({ ok: true });
    }
  });

  it("only names stages that exist, and outcomes that exist for the record type", () => {
    const ids = new Set(ADEETIE_STAGES.map((s) => s.id));
    for (const [stage, p] of Object.entries(ADEETIE_STAGE_PROOF)) {
      expect(ids.has(stage), stage).toBe(true);
      for (const o of p.outcomes) expect(OUTCOMES_BY_TYPE[p.recordType], `${stage}/${o}`).toContain(o);
      expect(p.because.length).toBeGreaterThan(20);
    }
  });

  it("describes the requirement in words", () => {
    expect(describeProof("DPR_APPROVED")).toBe("Needs a committee decision record: approved.");
    expect(describeProof("IMPLEMENTATION")).toBe("Needs a loan sanction record: sanctioned.");
    expect(describeProof("EOI")).toBeNull();
  });
});

describe("checkStageEntry", () => {
  it("refuses when no record exists, and says which one is needed", () => {
    const c = checkStageEntry("IMPLEMENTATION", []);
    expect(c.ok).toBe(false);
    if (!c.ok) {
      expect(c.message).toMatch(/needs a loan sanction record: sanctioned/);
      expect(c.message).toMatch(/None is recorded/);
    }
  });

  it("allows the move when the proving record stands", () => {
    expect(checkStageEntry("DPR_APPROVED", [rec("committee_decision", "approved")])).toEqual({ ok: true });
    expect(checkStageEntry("IMPLEMENTATION", [rec("loan_sanction", "sanctioned")])).toEqual({ ok: true });
    expect(checkStageEntry("MV", [rec("completion_notice", "notified")])).toEqual({ ok: true });
    expect(checkStageEntry("MV_ACCEPTED", [rec("mv_acceptance", "accepted")])).toEqual({ ok: true });
  });

  it("refuses a record of the wrong outcome and names it", () => {
    const c = checkStageEntry("DPR_APPROVED", [rec("committee_decision", "changes_requested")]);
    expect(c.ok).toBe(false);
    if (!c.ok) expect(c.message).toMatch(/latest committee decision record is "changes requested"/);
  });

  it("ignores records of other types", () => {
    const c = checkStageEntry("IMPLEMENTATION", [rec("committee_decision", "approved")]);
    expect(c.ok).toBe(false);
  });

  it("lets a later refusal outrank an earlier grant", () => {
    const rows = [
      rec("loan_sanction", "sanctioned", { occurred_on: "2027-01-10" }),
      rec("loan_sanction", "declined", { occurred_on: "2027-02-01" }),
    ];
    expect(checkStageEntry("IMPLEMENTATION", rows).ok).toBe(false);
  });

  it("lets a grant after an earlier refusal stand", () => {
    const rows = [
      rec("mv_acceptance", "returned", { occurred_on: "2027-01-10" }),
      rec("mv_acceptance", "accepted", { occurred_on: "2027-03-01" }),
    ];
    expect(checkStageEntry("MV_ACCEPTED", rows)).toEqual({ ok: true });
  });

  it("uses the correction, not the record it replaces", () => {
    const first = rec("committee_decision", "rejected", { id: "first" });
    const fix = rec("committee_decision", "approved", { supersedes_id: "first" });
    expect(checkStageEntry("DPR_APPROVED", [first, fix])).toEqual({ ok: true });
    const wrong = rec("committee_decision", "approved", { id: "wrong" });
    const fixToRejected = rec("committee_decision", "rejected", { supersedes_id: "wrong" });
    expect(checkStageEntry("DPR_APPROVED", [wrong, fixToRejected]).ok).toBe(false);
  });

  it("accepts any step that shows the subvention has started, but not a lone rejection", () => {
    for (const o of ["commencement_directed", "claim_lodged", "claim_approved", "released"]) {
      expect(checkStageEntry("SUBVENTION", [rec("subvention_claim", o)]), o).toEqual({ ok: true });
    }
    expect(checkStageEntry("SUBVENTION", [rec("subvention_claim", "claim_rejected")]).ok).toBe(false);
    expect(checkStageEntry("SUBVENTION", []).ok).toBe(false);
  });

  it("does not depend on the order the rows arrive in", () => {
    const a = rec("loan_sanction", "declined", { occurred_on: "2027-01-01" });
    const b = rec("loan_sanction", "sanctioned", { occurred_on: "2027-02-01" });
    expect(checkStageEntry("IMPLEMENTATION", [a, b])).toEqual({ ok: true });
    expect(checkStageEntry("IMPLEMENTATION", [b, a])).toEqual({ ok: true });
  });
});

describe("latestStanding", () => {
  it("is null with no record of the type", () => {
    expect(latestStanding([], "loan_sanction")).toBeNull();
    expect(latestStanding([rec("committee_decision", "approved")], "loan_sanction")).toBeNull();
  });

  it("breaks a tie on the date by the time it was entered", () => {
    const a = rec("loan_sanction", "declined", { created_at: "2027-01-10T09:00:00Z" });
    const b = rec("loan_sanction", "sanctioned", { created_at: "2027-01-10T11:00:00Z" });
    expect(latestStanding([a, b], "loan_sanction")?.outcome).toBe("sanctioned");
  });
});
