/**
 * The ADEETIE journey after the DPR, end to end through the pure modules: outcome records
 * (ADR 0028), the proposed and sanctioned loan (ADR 0029), stage proof (ADR 0031) and the
 * subvention summary (ADR 0035). No database. The values are the synthetic Foundry scenario's.
 */
import { describe, expect, it } from "vitest";
import { ADEETIE_STAGES, assertStageMove } from "../stages/stages";
import { checkStageEntry } from "./stageProof";
import { sanctionedLoanFrom } from "./loanTerms";
import { summarizeSubvention } from "./subvention";
import { runAdeetieRules } from "../rules/adeetie";
import { ADEETIE_SEED_ELIGIBILITY } from "../../fixtures/adeetieSeed";

interface Rec {
  id: string;
  record_type: "committee_decision" | "loan_sanction" | "completion_notice" | "mv_acceptance" | "subvention_claim";
  outcome: string;
  occurred_on: string;
  created_at: string;
  supersedes_id: string | null;
  amount_inr: number | null;
  rate_pct: number | null;
  period_label: string | null;
  reference_no: string | null;
}

let n = 0;
function rec(record_type: Rec["record_type"], outcome: string, occurred_on: string, over: Partial<Rec> = {}): Rec {
  n += 1;
  return {
    id: `j${n}`,
    record_type,
    outcome,
    occurred_on,
    created_at: `${occurred_on}T09:00:00Z`,
    supersedes_id: null,
    amount_inr: null,
    rate_pct: null,
    period_label: null,
    reference_no: `REF-${n}`,
    ...over,
  };
}

/** Walk the stage list forward from EoI as far as the records allow. Returns the stage reached. */
function walk(records: readonly Rec[]): string {
  let at: string | null = null;
  for (const s of ADEETIE_STAGES) {
    if (s.id === at) continue;
    assertStageMove(ADEETIE_STAGES, at, s.id);
    if (!checkStageEntry(s.id, records).ok) return at ?? "none";
    at = s.id;
  }
  return at ?? "none";
}

describe("the ADEETIE journey", () => {
  it("stops at each stage until the record that proves it exists", () => {
    const records: Rec[] = [];
    expect(walk(records)).toBe("DPR_FINAL");

    records.push(rec("committee_decision", "approved", "2025-06-24"));
    expect(walk(records)).toBe("LOAN");

    records.push(rec("loan_sanction", "sanctioned", "2025-08-12", { amount_inr: 18_000_000, rate_pct: 9.5 }));
    expect(walk(records)).toBe("IMPLEMENTATION");

    records.push(rec("completion_notice", "notified", "2025-10-24"));
    expect(walk(records)).toBe("MV");

    records.push(rec("mv_acceptance", "accepted", "2026-11-20"));
    expect(walk(records)).toBe("MV_ACCEPTED");

    records.push(rec("subvention_claim", "commencement_directed", "2026-11-28"));
    expect(walk(records)).toBe("CLOSED");
  });

  it("falls back when a later record refuses what an earlier one granted", () => {
    const records = [
      rec("committee_decision", "approved", "2025-06-24"),
      rec("loan_sanction", "sanctioned", "2025-08-12", { amount_inr: 18_000_000, rate_pct: 9.5 }),
      rec("loan_sanction", "declined", "2025-09-01"),
    ];
    expect(walk(records)).toBe("LOAN");
    expect(sanctionedLoanFrom(records)).toBeNull();
  });

  it("tests the sanctioned loan with the eligibility rules once it is recorded", () => {
    const records = [rec("loan_sanction", "sanctioned", "2025-08-12", { amount_inr: 160_000_000, rate_pct: 9.5 })];
    const s = sanctionedLoanFrom(records)!;
    const r = runAdeetieRules({
      baselinePeriodLabel: "FY2024-25",
      expectedMonths: [],
      energyBalance: [],
      meterCalibrations: [],
      eligibility: { ...ADEETIE_SEED_ELIGIBILITY, sanctionedLoan: { loanAmountINR: s.amountInr, ratePct: s.ratePct } },
    });
    const range = r.findings.filter((f) => f.ruleId === "AD-ELG003");
    expect(range).toHaveLength(1);
    expect(range[0]?.detail).toMatch(/^Sanctioned loan of /);
  });

  it("summarises the subvention claims that follow", () => {
    const records = [
      rec("mv_acceptance", "accepted", "2026-11-20"),
      rec("subvention_claim", "commencement_directed", "2026-11-28"),
      rec("subvention_claim", "claim_lodged", "2027-01-05", { period_label: "Q3 FY2026-27", amount_inr: 250_000 }),
      rec("subvention_claim", "released", "2027-02-10", { period_label: "Q3 FY2026-27", amount_inr: 248_000 }),
    ];
    const s = summarizeSubvention(records);
    expect(s.mvDecision?.outcome).toBe("accepted");
    expect(s.commencement?.occurredOn).toBe("2026-11-28");
    expect(s.periods).toHaveLength(1);
    expect(s.releasedRecordedInr).toBe(248_000);
  });
});
