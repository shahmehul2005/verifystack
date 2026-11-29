import { describe, expect, it } from "vitest";
import { sanctionedLoanFrom, type SanctionRecordLike } from "./loanTerms";

let n = 0;
function rec(over: Partial<SanctionRecordLike> = {}): SanctionRecordLike {
  n += 1;
  return {
    id: `r${n}`,
    record_type: "loan_sanction",
    supersedes_id: null,
    outcome: "sanctioned",
    occurred_on: "2027-01-10",
    created_at: `2027-01-10T10:00:0${n % 10}Z`,
    amount_inr: 2_00_00_000,
    rate_pct: 9.5,
    reference_no: "SAN/2027/118",
    ...over,
  };
}

describe("sanctionedLoanFrom", () => {
  it("is null with no records", () => {
    expect(sanctionedLoanFrom([])).toBeNull();
  });

  it("reads the terms of a sanction", () => {
    const r = rec();
    expect(sanctionedLoanFrom([r])).toEqual({
      recordId: r.id,
      amountInr: 2_00_00_000,
      ratePct: 9.5,
      occurredOn: "2027-01-10",
      referenceNo: "SAN/2027/118",
    });
  });

  it("reads numeric columns that arrive as strings", () => {
    const got = sanctionedLoanFrom([rec({ amount_inr: "15000000.00", rate_pct: "9.500" })]);
    expect(got?.amountInr).toBe(15_000_000);
    expect(got?.ratePct).toBe(9.5);
  });

  it("is null when the only record is a decline", () => {
    expect(sanctionedLoanFrom([rec({ outcome: "declined", amount_inr: null, rate_pct: null })])).toBeNull();
  });

  it("ignores records of other types", () => {
    expect(
      sanctionedLoanFrom([rec({ record_type: "subvention_claim", amount_inr: 5_00_000, rate_pct: null })])
    ).toBeNull();
  });

  it("uses the correction, not the record it replaces", () => {
    const first = rec({ amount_inr: 2_00_00_000 });
    const fix = rec({ supersedes_id: first.id, amount_inr: 1_80_00_000 });
    expect(sanctionedLoanFrom([first, fix])?.amountInr).toBe(1_80_00_000);
  });

  it("ignores a replaced record whatever the order of the rows", () => {
    const first = rec({ amount_inr: 2_00_00_000 });
    const fix = rec({ supersedes_id: first.id, amount_inr: 1_80_00_000 });
    expect(sanctionedLoanFrom([fix, first])?.recordId).toBe(fix.id);
  });

  it("takes the latest by the date on the letter", () => {
    const early = rec({ occurred_on: "2027-01-10", amount_inr: 2_00_00_000 });
    const late = rec({ occurred_on: "2027-03-02", amount_inr: 1_50_00_000 });
    expect(sanctionedLoanFrom([late, early])?.amountInr).toBe(1_50_00_000);
  });

  it("breaks a tie on the date by the time it was entered", () => {
    const a = rec({ created_at: "2027-01-10T09:00:00Z", amount_inr: 1_00_00_000 });
    const b = rec({ created_at: "2027-01-10T11:00:00Z", amount_inr: 1_10_00_000 });
    expect(sanctionedLoanFrom([a, b])?.amountInr).toBe(1_10_00_000);
  });

  it("is null when a later decline follows a sanction", () => {
    const sanction = rec({ occurred_on: "2027-01-10" });
    const decline = rec({ occurred_on: "2027-02-01", outcome: "declined", amount_inr: null, rate_pct: null });
    expect(sanctionedLoanFrom([sanction, decline])).toBeNull();
  });

  it("is the sanction when a decline came first", () => {
    const decline = rec({ occurred_on: "2027-01-05", outcome: "declined", amount_inr: null, rate_pct: null });
    const sanction = rec({ occurred_on: "2027-02-01" });
    expect(sanctionedLoanFrom([decline, sanction])?.recordId).toBe(sanction.id);
  });

  it("treats a sanction row without an amount or rate as none, not a guess", () => {
    expect(sanctionedLoanFrom([rec({ amount_inr: null })])).toBeNull();
    expect(sanctionedLoanFrom([rec({ rate_pct: null })])).toBeNull();
    expect(sanctionedLoanFrom([rec({ amount_inr: 0 })])).toBeNull();
  });

  it("keeps a null reference number", () => {
    expect(sanctionedLoanFrom([rec({ reference_no: null })])?.referenceNo).toBeNull();
  });
});
