import { describe, expect, it } from "vitest";
import {
  CEMENT_STREAMS,
  CATEGORY_METADATA,
  STOCK_FUELS,
  computeAnnualRollup,
  computeStockBalances,
  getFiscalMonths,
  getStreamDefinition,
  type CalendarGridData,
  type CalendarReading,
  type MonthCell,
  type StreamCalendarRow,
} from "./index";

const MONTHS = getFiscalMonths("FY2023-24");

function reading(streamKey: string, monthKey: string, value: number): CalendarReading {
  return {
    id: `${streamKey}-${monthKey}`,
    engagementId: "eng-1",
    streamKey,
    monthKey,
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-28`,
    sourceType: "corroboration",
    valueNumeric: value,
    unit: "t",
    standardValue: value,
    standardUnit: "t",
    state: "accepted",
  };
}

/** Cells for a stream; `values[i]` is month i (April first), null for an empty month. */
function cells(streamKey: string, values: (number | null)[]): MonthCell[] {
  return MONTHS.map((m, i) => ({
    monthKey: m.key,
    label: m.label,
    startDate: m.startDate,
    endDate: m.endDate,
    ...(values[i] != null ? { corroboration: reading(streamKey, m.key, values[i]!) } : {}),
    isComplete: values[i] != null,
  }));
}

function row(key: string, values: (number | null)[]): StreamCalendarRow {
  const stream = getStreamDefinition(key)!;
  const months = cells(key, values);
  return { stream, months, annualRollup: computeAnnualRollup(stream, months) };
}

function grid(rows: StreamCalendarRow[]): CalendarGridData {
  return {
    engagementId: "eng-1",
    complianceYear: "FY2023-24",
    months: MONTHS,
    categories: [{ category: "fuel_stock", label: "Fuel Stock Movement", scope: "other", rows }],
    summary: { totalStreams: rows.length, activeStreamsCount: rows.length, complete12MonthStreams: 0, totalReadingsCount: 0, varianceAlertsCount: 0 },
  };
}

const twelve = (v: number) => Array.from({ length: 12 }, () => v);

describe("fuel stock streams", () => {
  it("defines opening, receipts, moved out and closing for coal, imported coal and petcoke", () => {
    expect(STOCK_FUELS.map((f) => f.fuel)).toEqual(["coal", "imported_coal", "petcoke"]);
    for (const f of STOCK_FUELS) {
      expect([f.opening.aggregation, f.receipts.aggregation, f.transferOut.aggregation, f.closing.aggregation]).toEqual([
        "first",
        "sum",
        "sum",
        "latest",
      ]);
      expect(f.consumption.key).toBe(`${f.fuel}_quantity`);
    }
    expect(CEMENT_STREAMS.filter((s) => s.category === "fuel_stock")).toHaveLength(12);
    expect(CATEGORY_METADATA.fuel_stock.label).toBe("Fuel Stock Movement");
  });

  it("no longer maps the legacy coal_stock_receipts key to consumption", () => {
    expect(getStreamDefinition("coal_stock_receipts")?.key).toBe("coal_receipts");
  });

  it("rolls opening stock up from April only and closing stock from March only", () => {
    const opening = getStreamDefinition("petcoke_opening_stock")!;
    const closing = getStreamDefinition("petcoke_closing_stock")!;
    expect(computeAnnualRollup(opening, cells("x", [100, 200, ...twelve(5).slice(2)])).value).toBe(100);
    expect(computeAnnualRollup(opening, cells("x", [null, 200, ...twelve(5).slice(2)])).value).toBeNull();
    expect(computeAnnualRollup(closing, cells("x", [...twelve(5).slice(1), 300])).value).toBe(300);
    expect(computeAnnualRollup(closing, cells("x", [...twelve(5).slice(1), null])).value).toBeNull();
  });
});

describe("computeStockBalances", () => {
  // Petcoke: opening 1,000 t, 500 t received and 480 t burned a month, 20 t a month to stock.
  const opening = Array.from({ length: 12 }, (_, i) => 1_000 + 20 * i);
  const closing = opening.map((o) => o + 20);

  it("reconciles a balanced year month by month and for the year", () => {
    const [b] = computeStockBalances(
      grid([
        row("petcoke_opening_stock", opening),
        row("petcoke_receipts", twelve(500)),
        row("petcoke_closing_stock", closing),
        row("petcoke_quantity", twelve(480)),
      ])
    );
    expect(b!.label).toBe("Petcoke");
    expect(b!.months.every((m) => m.status === "reconciled" && m.residual === 0)).toBe(true);
    expect(b!.annual).toMatchObject({ opening: 1_000, receipts: 6_000, closing: 1_240, implied: 5_760, consumption: 5_760, status: "reconciled" });
    expect(b!.continuityBreaks).toEqual([]);
  });

  it("subtracts fuel moved out and grades the residual by the MB001 bands", () => {
    const consumption = twelve(470);
    consumption[3] = 476; // implied 470: +6 t, 1.28% advisory
    consumption[4] = 490; // +20 t, 4.26% exceeds
    const [b] = computeStockBalances(
      grid([
        row("petcoke_opening_stock", opening),
        row("petcoke_receipts", twelve(500)),
        row("petcoke_transfer_out", twelve(10)),
        row("petcoke_closing_stock", closing),
        row("petcoke_quantity", consumption),
      ])
    );
    expect(b!.months[0]).toMatchObject({ implied: 470, residual: 0, status: "reconciled" });
    expect(b!.months[3]).toMatchObject({ residual: 6, residualPct: 1.28, status: "advisory" });
    expect(b!.months[4]).toMatchObject({ residual: 20, residualPct: 4.26, status: "exceeds" });
  });

  it("marks a month incomplete and names what it lacks", () => {
    const receipts = twelve(500) as (number | null)[];
    receipts[6] = null;
    const [b] = computeStockBalances(
      grid([
        row("petcoke_opening_stock", opening),
        row("petcoke_receipts", receipts),
        row("petcoke_closing_stock", closing),
      ])
    );
    expect(b!.months[6]).toMatchObject({ status: "incomplete", missing: ["receipts", "consumption"] });
    expect(b!.annual.status).toBe("incomplete");
  });

  it("reports a month whose opening is not the previous month's closing", () => {
    const shifted = [...opening];
    shifted[5] = shifted[5]! - 15; // stock write-down between September and October
    const [b] = computeStockBalances(
      grid([
        row("petcoke_opening_stock", shifted),
        row("petcoke_receipts", twelve(500)),
        row("petcoke_closing_stock", closing),
        row("petcoke_quantity", twelve(480)),
      ])
    );
    expect(b!.continuityBreaks).toEqual([
      { monthKey: MONTHS[5]!.key, label: MONTHS[5]!.label, previousClosing: 1_100, opening: 1_085 },
    ]);
  });

  it("skips fuels with no stock readings", () => {
    expect(computeStockBalances(grid([row("petcoke_quantity", twelve(480))]))).toEqual([]);
  });
});
