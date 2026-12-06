/**
 * Fuel stock balance for the calendar desk review (Detailed Procedure 5(8)(ii)):
 * activity data = received - moved out + opening stock - closing stock.
 *
 * Per fuel and per month, and for the year, the balance compares the consumption
 * the stock movement implies with the consumption recorded on the fuel's quantity
 * stream. Bands match MB001: within 0.5% reconciles, up to 2% is advisory, above
 * 2% exceeds. The bands are product policy (regulatory register), not BEE text.
 *
 * Code computes; models never do. Every number here is read from an accepted or
 * suggested calendar reading and combined by arithmetic only.
 */
import { STOCK_FUELS, type StockFuel } from "./streams";
import type { CalendarGridData, MonthCell, StreamCalendarRow } from "./types";

export const STOCK_RECONCILED_PCT = 0.5;
export const STOCK_ADVISORY_PCT = 2;

export type StockBalanceStatus = "reconciled" | "advisory" | "exceeds" | "incomplete";

export interface StockBalanceLine {
  /** "2023-04", or "annual". */
  periodKey: string;
  label: string;
  opening: number | null;
  receipts: number | null;
  /** Null when nothing is recorded; the balance then takes it as zero. */
  transferOut: number | null;
  closing: number | null;
  consumption: number | null;
  /** opening + receipts - moved out - closing, in tonnes. */
  implied: number | null;
  /** recorded consumption - implied, in tonnes. */
  residual: number | null;
  /** residual as a percentage of implied consumption. */
  residualPct: number | null;
  status: StockBalanceStatus;
  /** Labels of the figures the line needs and does not have. */
  missing: string[];
}

export interface StockContinuityBreak {
  monthKey: string;
  label: string;
  previousClosing: number;
  opening: number;
}

export interface FuelStockBalance {
  fuel: string;
  label: string;
  unit: string;
  months: StockBalanceLine[];
  annual: StockBalanceLine;
  /** Months whose opening stock differs from the previous month's closing stock. */
  continuityBreaks: StockContinuityBreak[];
}

/** The value the roll-up uses for a month: sourcing, then corroboration, then pro forma. */
function cellValue(cell: MonthCell | undefined): number | null {
  const reading = cell?.sourcing ?? cell?.corroboration ?? cell?.proforma;
  return reading && Number.isFinite(reading.standardValue) ? reading.standardValue : null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function statusFor(residualPct: number): StockBalanceStatus {
  const abs = Math.abs(residualPct);
  if (abs <= STOCK_RECONCILED_PCT) return "reconciled";
  if (abs <= STOCK_ADVISORY_PCT) return "advisory";
  return "exceeds";
}

function balanceLine(
  periodKey: string,
  label: string,
  values: {
    opening: number | null;
    receipts: number | null;
    transferOut: number | null;
    closing: number | null;
    consumption: number | null;
  }
): StockBalanceLine {
  const missing: string[] = [];
  if (values.opening === null) missing.push("opening stock");
  if (values.receipts === null) missing.push("receipts");
  if (values.closing === null) missing.push("closing stock");
  if (values.consumption === null) missing.push("consumption");
  if (missing.length > 0) {
    return { periodKey, label, ...values, implied: null, residual: null, residualPct: null, status: "incomplete", missing };
  }
  const implied = round3(values.opening! + values.receipts! - (values.transferOut ?? 0) - values.closing!);
  const residual = round3(values.consumption! - implied);
  let residualPct: number;
  if (implied === 0) residualPct = residual === 0 ? 0 : Infinity;
  else residualPct = Math.round((residual / implied) * 10_000) / 100;
  return { periodKey, label, ...values, implied, residual, residualPct, status: statusFor(residualPct), missing };
}

function fuelBalance(fuel: StockFuel, rows: Map<string, StreamCalendarRow>): FuelStockBalance | null {
  const row = (key: string) => rows.get(key);
  const opening = row(fuel.opening.key);
  const receipts = row(fuel.receipts.key);
  const transferOut = row(fuel.transferOut.key);
  const closing = row(fuel.closing.key);
  const consumption = row(fuel.consumption.key);
  const stockRows = [opening, receipts, transferOut, closing];
  const hasStockData = stockRows.some((r) => r?.months.some((m) => cellValue(m) !== null));
  if (!hasStockData) return null;

  const monthSource = (opening ?? receipts ?? closing ?? consumption)!;
  const months = monthSource.months.map((m, i) =>
    balanceLine(m.monthKey, m.label, {
      opening: cellValue(opening?.months[i]),
      receipts: cellValue(receipts?.months[i]),
      transferOut: cellValue(transferOut?.months[i]),
      closing: cellValue(closing?.months[i]),
      consumption: cellValue(consumption?.months[i]),
    })
  );

  const annual = balanceLine("annual", "Year", {
    opening: opening?.annualRollup.value ?? null,
    receipts: receipts?.annualRollup.value ?? null,
    transferOut: transferOut?.annualRollup.value ?? null,
    closing: closing?.annualRollup.value ?? null,
    consumption: consumption?.annualRollup.value ?? null,
  });

  const continuityBreaks: StockContinuityBreak[] = [];
  for (let i = 1; i < months.length; i++) {
    const previousClosing = months[i - 1]!.closing;
    const open = months[i]!.opening;
    if (previousClosing === null || open === null) continue;
    if (Math.abs(open - previousClosing) > 0.001) {
      continuityBreaks.push({ monthKey: months[i]!.periodKey, label: months[i]!.label, previousClosing, opening: open });
    }
  }

  return { fuel: fuel.fuel, label: fuel.label, unit: fuel.consumption.standardUnit, months, annual, continuityBreaks };
}

/** Stock balances for every fuel with at least one stock reading on the calendar. */
export function computeStockBalances(grid: CalendarGridData): FuelStockBalance[] {
  const rows = new Map<string, StreamCalendarRow>();
  for (const cat of grid.categories) for (const r of cat.rows) rows.set(r.stream.key, r);
  return STOCK_FUELS.map((f) => fuelBalance(f, rows)).filter((b): b is FuelStockBalance => b !== null);
}
