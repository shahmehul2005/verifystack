import { describe, expect, it } from "vitest";
import { MAX_SUBVENTION_PERIODS, summarizeSubvention, type SubventionRow } from "./subvention";

let n = 0;
function rec(outcome: string, over: Partial<SubventionRow> = {}): SubventionRow {
  n += 1;
  return {
    id: `r${n}`,
    record_type: "subvention_claim",
    supersedes_id: null,
    outcome,
    occurred_on: "2027-01-10",
    created_at: `2027-01-10T10:00:${String(n % 60).padStart(2, "0")}Z`,
    period_label: null,
    amount_inr: null,
    reference_no: null,
    ...over,
  };
}

describe("summarizeSubvention", () => {
  it("is empty with no records", () => {
    const s = summarizeSubvention([]);
    expect(s.commencement).toBeNull();
    expect(s.periods).toEqual([]);
    expect(s.releasedRecordedInr).toBe(0);
    expect(s.mvDecision).toBeNull();
    expect(s.overPeriodLimit).toBe(false);
  });

  it("reads the direction to begin", () => {
    const s = summarizeSubvention([rec("commencement_directed", { reference_no: "BEE/SUB/1", occurred_on: "2027-01-05" })]);
    expect(s.commencement).toMatchObject({ occurredOn: "2027-01-05", referenceNo: "BEE/SUB/1" });
    expect(s.periods).toEqual([]);
  });

  it("shows each period's latest status, not every step", () => {
    const s = summarizeSubvention([
      rec("claim_lodged", { period_label: "Q1 FY2027-28", occurred_on: "2027-07-05", amount_inr: 250000 }),
      rec("claim_approved", { period_label: "Q1 FY2027-28", occurred_on: "2027-08-01", amount_inr: 250000 }),
      rec("released", { period_label: "Q1 FY2027-28", occurred_on: "2027-08-20", amount_inr: "248000.00" }),
      rec("claim_lodged", { period_label: "Q2 FY2027-28", occurred_on: "2027-10-05", amount_inr: 251000 }),
    ]);
    expect(s.periods.map((p) => [p.label, p.status, p.amountInr])).toEqual([
      ["Q1 FY2027-28", "released", 248000],
      ["Q2 FY2027-28", "claim_lodged", 251000],
    ]);
    expect(s.releasedRecordedInr).toBe(248000);
  });

  it("groups labels that differ only in spacing or case", () => {
    const s = summarizeSubvention([
      rec("claim_lodged", { period_label: "Q1 FY2027-28", occurred_on: "2027-07-05" }),
      rec("released", { period_label: " q1  fy2027-28 ", occurred_on: "2027-08-20", amount_inr: 10 }),
    ]);
    expect(s.periods).toHaveLength(1);
    expect(s.periods[0]!.status).toBe("released");
  });

  it("uses a correction, not the record it replaces", () => {
    const wrong = rec("released", { id: "w", period_label: "Q1", amount_inr: 900000 });
    const fix = rec("released", { supersedes_id: "w", period_label: "Q1", amount_inr: 90000 });
    const s = summarizeSubvention([wrong, fix]);
    expect(s.releasedRecordedInr).toBe(90000);
  });

  it("counts a released period with no amount, rather than adding a zero silently", () => {
    const s = summarizeSubvention([rec("released", { period_label: "Q1" })]);
    expect(s.releasedRecordedInr).toBe(0);
    expect(s.releasedWithoutAmount).toBe(1);
  });

  it("does not add amounts of periods that are not released", () => {
    const s = summarizeSubvention([
      rec("claim_rejected", { period_label: "Q1", amount_inr: 100 }),
      rec("claim_approved", { period_label: "Q2", amount_inr: 200 }),
    ]);
    expect(s.releasedRecordedInr).toBe(0);
  });

  it("flags more periods than three years of quarters", () => {
    const rows = Array.from({ length: MAX_SUBVENTION_PERIODS + 1 }, (_, i) =>
      rec("claim_lodged", { period_label: `P${i + 1}`, occurred_on: `2027-01-${String(i + 1).padStart(2, "0")}` })
    );
    expect(summarizeSubvention(rows).overPeriodLimit).toBe(true);
    expect(summarizeSubvention(rows.slice(0, MAX_SUBVENTION_PERIODS)).overPeriodLimit).toBe(false);
  });

  it("reports the latest M&V decision alongside", () => {
    const s = summarizeSubvention([
      { ...rec("returned"), record_type: "mv_acceptance", occurred_on: "2027-01-01" },
      { ...rec("accepted"), record_type: "mv_acceptance", occurred_on: "2027-02-01" },
    ]);
    expect(s.mvDecision).toEqual({ outcome: "accepted", occurredOn: "2027-02-01" });
  });

  it("ignores records of other types and claims with no period", () => {
    const s = summarizeSubvention([
      { ...rec("sanctioned"), record_type: "loan_sanction", period_label: "Q1" },
      rec("claim_lodged"),
    ]);
    expect(s.periods).toEqual([]);
  });
});
