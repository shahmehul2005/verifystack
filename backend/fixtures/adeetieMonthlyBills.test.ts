import { describe, expect, it } from "vitest";
import { ADEETIE_BASELINE_BILLS, ADEETIE_POST_BILLS, KWH_TO_MJ } from "./adeetieMonthlyBills";
import { ADEETIE_BASELINE_FACTS, ADEETIE_FY2425_MONTHS } from "./adeetieSeed";
import { expectedMonthsOf, placeBills } from "../domain/adeetie/baselineMonths";
import { runAdeetieRules, type AdeetieContext } from "../domain/rules/adeetie";

function ctx(over: Partial<AdeetieContext>): AdeetieContext {
  return {
    baselinePeriodLabel: "FY2024-25",
    expectedMonths: expectedMonthsOf("FY2024-25"),
    energyBalance: [],
    meterCalibrations: [],
    ...over,
  };
}

const bills = (list: typeof ADEETIE_BASELINE_BILLS) =>
  list.map((b) => ({ documentId: `bill-${b.month}`, periodStart: b.periodStart, periodEnd: b.periodEnd, factIds: [`f-${b.month}`] }));

describe("synthetic monthly bills agree with the demo seed", () => {
  it("adds up to the seed's annual electricity", () => {
    const annual = ADEETIE_BASELINE_FACTS.find((f) => f.field_path === "electricity.activeEnergy");
    const sum = ADEETIE_BASELINE_BILLS.reduce((a, b) => a + b.billedKwh, 0);
    expect(sum).toBe(4_812_000);
    expect(annual?.value_json).toBe(sum);
  });

  it("covers the seed's baseline months, and twelve post-implementation months", () => {
    expect(ADEETIE_BASELINE_BILLS.map((b) => b.month)).toEqual(ADEETIE_FY2425_MONTHS);
    expect(ADEETIE_POST_BILLS).toHaveLength(12);
    expect(new Set(ADEETIE_POST_BILLS.map((b) => b.month)).size).toBe(12);
  });
});

describe("AD-TS001 on the synthetic bills", () => {
  it("is silent for the complete baseline year", () => {
    const placed = placeBills(bills(ADEETIE_BASELINE_BILLS));
    const r = runAdeetieRules(ctx({ baselineMonths: { present: placed.present, factIds: placed.factIds } }));
    expect(r.findings.filter((f) => f.ruleId === "AD-TS001")).toEqual([]);
  });

  it("blocks the missing_month variant and names January 2025", () => {
    const placed = placeBills(bills(ADEETIE_BASELINE_BILLS.filter((b) => b.month !== "2025-01")));
    const f = runAdeetieRules(ctx({ baselineMonths: { present: placed.present, factIds: placed.factIds } })).findings.filter(
      (x) => x.ruleId === "AD-TS001"
    );
    expect(f).toHaveLength(1);
    expect(f[0]?.severity).toBe("block");
    expect(f[0]?.detail).toMatch(/2025-01/);
  });

  it("does not count the duplicate_bill variant as an extra month", () => {
    const withDuplicate = [...ADEETIE_BASELINE_BILLS, ADEETIE_BASELINE_BILLS[3]!];
    const placed = placeBills(bills(withDuplicate));
    expect(placed.present).toHaveLength(12);
    expect(placed.billCount).toBe(13);
  });
});

describe("AD-EB001 on the synthetic bills and sub-meter", () => {
  const balance = (list: typeof ADEETIE_BASELINE_BILLS) =>
    list.map((b) => ({
      month: b.month,
      billedEnergyMJ: b.billedKwh * KWH_TO_MJ,
      meteredEnergyMJ: b.submeterKwh * KWH_TO_MJ,
      factIds: [`f-${b.month}`],
    }));

  it("closes within tolerance for the clean data", () => {
    const r = runAdeetieRules(ctx({ energyBalance: balance(ADEETIE_BASELINE_BILLS) }));
    expect(r.findings.filter((f) => f.ruleId === "AD-EB001")).toEqual([]);
  });

  it("warns on the energy_balance_gap variant's 10% month, and only that month", () => {
    const gap = ADEETIE_BASELINE_BILLS.map((b) => (b.month === "2024-08" ? { ...b, submeterKwh: b.billedKwh * 1.1 } : b));
    // The rule's per-month warning starts at five times its tolerance; 10% is below that at a 3%
    // tolerance, so the annual total is the test. Tighten the tolerance to make the month visible.
    const f = runAdeetieRules(ctx({ energyBalance: balance(gap), energyBalanceTolerancePct: 1.5 })).findings.filter(
      (x) => x.ruleId === "AD-EB001"
    );
    const monthly = f.filter((x) => /Single-month/.test(x.title));
    expect(monthly).toHaveLength(1);
    expect(monthly[0]?.detail).toMatch(/^2024-08:/);
  });
});
