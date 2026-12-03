import { describe, expect, it } from "vitest";
import { expectedMonthsOf, monthsOfPeriod, placeBills, type BillRead } from "./baselineMonths";

describe("monthsOfPeriod", () => {
  it("places a calendar-month bill in its month", () => {
    expect(monthsOfPeriod("2024-04-01", "2024-04-30")).toEqual(["2024-04"]);
    expect(monthsOfPeriod("2024-02-01", "2024-02-29")).toEqual(["2024-02"]);
  });

  it("places an offset bill in the month holding most of its days", () => {
    expect(monthsOfPeriod("2024-04-15", "2024-05-14")).toEqual(["2024-04"]);
    expect(monthsOfPeriod("2024-04-20", "2024-05-19")).toEqual(["2024-05"]);
    expect(monthsOfPeriod("2024-12-28", "2025-01-27")).toEqual(["2025-01"]);
  });

  it("sends an exact tie to the later month", () => {
    // 16 April to 15 May: 15 days in April, 15 in May.
    expect(monthsOfPeriod("2024-04-16", "2024-05-15")).toEqual(["2024-05"]);
  });

  it("counts a two-month bill for both months", () => {
    expect(monthsOfPeriod("2024-04-01", "2024-05-31")).toEqual(["2024-04", "2024-05"]);
  });

  it("does not count a sliver of a long period", () => {
    // 20 March to 31 May: 12 days in March, 30 in April, 31 in May.
    expect(monthsOfPeriod("2024-03-20", "2024-05-31")).toEqual(["2024-04", "2024-05"]);
  });

  it("places nothing for an unreadable or reversed period", () => {
    expect(monthsOfPeriod("not a date", "2024-04-30")).toEqual([]);
    expect(monthsOfPeriod("2024-04-30", "2024-04-01")).toEqual([]);
    expect(monthsOfPeriod("2024-02-31", "2024-03-30")).toEqual([]);
  });
});

describe("expectedMonthsOf", () => {
  it("lists the twelve months of a financial year, April to March", () => {
    expect(expectedMonthsOf("FY2024-25")).toEqual([
      "2024-04", "2024-05", "2024-06", "2024-07", "2024-08", "2024-09",
      "2024-10", "2024-11", "2024-12", "2025-01", "2025-02", "2025-03",
    ]);
  });

  it("is empty when the label is not a financial year", () => {
    expect(expectedMonthsOf("2024")).toEqual([]);
    expect(expectedMonthsOf("")).toEqual([]);
    expect(expectedMonthsOf(null)).toEqual([]);
  });
});

function bill(id: string, start: string | null, end: string | null, facts: string[] = [`f-${id}`]): BillRead {
  return { documentId: id, periodStart: start, periodEnd: end, factIds: facts };
}

describe("placeBills", () => {
  it("collects the months and the facts behind them", () => {
    const r = placeBills([
      bill("a", "2024-04-01", "2024-04-30"),
      bill("b", "2024-05-01", "2024-05-31"),
    ]);
    expect(r.present).toEqual(["2024-04", "2024-05"]);
    expect(r.factIds).toEqual(["f-a", "f-b"]);
    expect(r.unplaced).toEqual([]);
    expect(r.billCount).toBe(2);
  });

  it("returns a bill with no period instead of guessing a month", () => {
    const r = placeBills([bill("a", "2024-04-01", "2024-04-30"), bill("b", null, null)]);
    expect(r.present).toEqual(["2024-04"]);
    expect(r.unplaced).toEqual(["b"]);
    expect(r.factIds).toEqual(["f-a"]);
  });

  it("counts a month once however many bills fall in it", () => {
    const r = placeBills([bill("a", "2024-04-01", "2024-04-30"), bill("b", "2024-04-01", "2024-04-30")]);
    expect(r.present).toEqual(["2024-04"]);
    expect(r.billCount).toBe(2);
  });

  it("is empty with no bills", () => {
    expect(placeBills([])).toEqual({ present: [], factIds: [], unplaced: [], billCount: 0 });
  });
});
