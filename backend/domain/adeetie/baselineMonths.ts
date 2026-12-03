/**
 * Which months of the baseline year have electricity-bill evidence (ADR 0032).
 *
 * Rule AD-TS001 asks whether the baseline year is complete. It needs to know which months have
 * energy data. For an engagement evidenced by monthly electricity bills, that is the set of
 * months the accepted bills cover. This module places each bill in a month from the billing
 * period printed on it. It adds no energy, converts no unit and computes no SEC.
 *
 * Placing a bill in a month:
 *   - A period of up to 45 days is one billing month: the calendar month holding most of its days
 *     (a tie goes to the later month). A bill for 15 April to 14 May counts for April.
 *   - A longer period (a two-month bill) counts for every month holding at least 15 of its days.
 *   - A bill with no readable period is not placed. It is returned, not guessed.
 *
 * Pure: no I/O.
 */

import { fiscalYearWindow } from "../calendar/months";

const DAY_MS = 86_400_000;
const SINGLE_MONTH_MAX_DAYS = 45;
const MIN_DAYS_IN_MONTH_FOR_LONG_PERIOD = 15;

function parseIso(d: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const back = new Date(t);
  if (back.getUTCFullYear() !== Number(m[1]) || back.getUTCMonth() !== Number(m[2]) - 1) return null;
  return t;
}

/** The "YYYY-MM" months a billing period counts for, or an empty list when it cannot be placed. */
export function monthsOfPeriod(start: string, end: string): string[] {
  const a = parseIso(start);
  const b = parseIso(end);
  if (a === null || b === null || b < a) return [];

  const days = new Map<string, number>();
  for (let t = a; t <= b; t += DAY_MS) {
    const key = new Date(t).toISOString().slice(0, 7);
    days.set(key, (days.get(key) ?? 0) + 1);
  }
  const total = Math.round((b - a) / DAY_MS) + 1;

  if (total <= SINGLE_MONTH_MAX_DAYS) {
    let best: string | null = null;
    for (const [key, n] of [...days.entries()].sort(([x], [y]) => x.localeCompare(y))) {
      if (best === null || n >= (days.get(best) ?? 0)) best = key; // a tie keeps the later month
    }
    return best ? [best] : [];
  }
  return [...days.entries()]
    .filter(([, n]) => n >= MIN_DAYS_IN_MONTH_FOR_LONG_PERIOD)
    .map(([key]) => key)
    .sort();
}

/** The 12 "YYYY-MM" months of a financial year label such as "FY2024-25", or [] when it is not one. */
export function expectedMonthsOf(complianceYear: string | null | undefined): string[] {
  const w = fiscalYearWindow(complianceYear);
  if (!w) return [];
  const startYear = Number(w.start.slice(0, 4));
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    const month = ((3 + i) % 12) + 1; // April is 4
    const year = month >= 4 ? startYear : startYear + 1;
    out.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return out;
}

/** One electricity bill as read from its accepted facts. */
export interface BillRead {
  documentId: string;
  /** ISO dates, or null when the bill's period is not among the accepted facts or is unreadable. */
  periodStart: string | null;
  periodEnd: string | null;
  /** The ids of the facts the period and energy were read from. */
  factIds: string[];
}

export interface BaselineMonthsResult {
  /** Months with at least one bill, sorted. */
  present: string[];
  /** Fact ids behind the placed bills, for the finding's evidence references. */
  factIds: string[];
  /** Bills counted for no month. */
  unplaced: string[];
  /** How many bills were read in all. */
  billCount: number;
}

export function placeBills(bills: readonly BillRead[]): BaselineMonthsResult {
  const present = new Set<string>();
  const factIds: string[] = [];
  const unplaced: string[] = [];
  for (const bill of bills) {
    const months =
      bill.periodStart && bill.periodEnd ? monthsOfPeriod(bill.periodStart, bill.periodEnd) : [];
    if (months.length === 0) {
      unplaced.push(bill.documentId);
      continue;
    }
    for (const m of months) present.add(m);
    factIds.push(...bill.factIds);
  }
  return { present: [...present].sort(), factIds, unplaced, billCount: bills.length };
}
