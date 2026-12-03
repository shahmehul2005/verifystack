/**
 * Interest subvention tracking (ADR 0035).
 *
 * A read-only summary of the subvention steps the firm has recorded as outcome records
 * (ADR 0028): the direction to begin, and the claims per period with their latest status.
 * It computes no subvention, interest or repayment, and does not check an amount. Amounts
 * are shown as recorded from the letters. The one sum, the total of amounts recorded as
 * released, adds what was typed in and says so.
 *
 * What the guidelines fix, and this summary uses only to compare a count:
 *   at most three years of subvention   OG Benefits (a); IG 5
 *   reimbursed quarterly                IG 8.4
 * so at most twelve quarterly periods. The guidelines do not say here when the three years
 * start, so no end date is computed.
 *
 * Pure: no I/O.
 */

import { currentOutcomes, latestStanding, type OutcomeRecordLike } from "./outcomes";

export const MAX_SUBVENTION_PERIODS = 12;

export interface SubventionRow extends OutcomeRecordLike {
  outcome: string;
  occurred_on: string;
  created_at: string;
  period_label: string | null;
  amount_inr: number | string | null;
  reference_no: string | null;
}

export interface SubventionPeriod {
  label: string;
  /** Outcome of the latest standing record for the period. */
  status: string;
  occurredOn: string;
  amountInr: number | null;
  referenceNo: string | null;
  recordId: string;
}

export interface SubventionSummary {
  /** The latest standing direction to begin the subvention, if any. */
  commencement: { occurredOn: string; referenceNo: string | null; recordId: string } | null;
  periods: SubventionPeriod[];
  /** Sum of the amounts recorded on periods whose latest status is "released". */
  releasedRecordedInr: number;
  /** Periods whose latest status is "released" but carry no amount. */
  releasedWithoutAmount: number;
  /** The latest standing decision on the M&V report, which the subvention depends on. */
  mvDecision: { outcome: string; occurredOn: string } | null;
  /** True when more distinct periods are recorded than three years of quarters allow. */
  overPeriodLimit: boolean;
}

function amount(v: number | string | null): number | null {
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Normalise a period label for grouping only: trim, collapse spaces, ignore case. The label shown is the latest record's own. */
function periodKey(label: string): string {
  return label.trim().replace(/\s+/g, " ").toLowerCase();
}

export function summarizeSubvention<T extends SubventionRow>(rows: readonly T[]): SubventionSummary {
  const standing = currentOutcomes(rows);
  const claims = standing.filter((r) => r.record_type === "subvention_claim");

  const commencementRecords = claims.filter((r) => r.outcome === "commencement_directed");
  const commencementLatest = latestStanding(commencementRecords, "subvention_claim");

  const byPeriod = new Map<string, T[]>();
  for (const r of claims) {
    if (!r.period_label || !r.period_label.trim()) continue;
    const k = periodKey(r.period_label);
    const list = byPeriod.get(k) ?? [];
    list.push(r);
    byPeriod.set(k, list);
  }

  const periods: SubventionPeriod[] = [];
  for (const list of byPeriod.values()) {
    const latest = [...list].sort(
      (a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at)
    )[0]!;
    periods.push({
      label: latest.period_label!.trim(),
      status: latest.outcome,
      occurredOn: latest.occurred_on,
      amountInr: amount(latest.amount_inr),
      referenceNo: latest.reference_no,
      recordId: latest.id,
    });
  }
  periods.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.label.localeCompare(b.label));

  const released = periods.filter((p) => p.status === "released");
  const mv = latestStanding(rows, "mv_acceptance");

  return {
    commencement: commencementLatest
      ? {
          occurredOn: commencementLatest.occurred_on,
          referenceNo: commencementLatest.reference_no,
          recordId: commencementLatest.id,
        }
      : null,
    periods,
    releasedRecordedInr: released.reduce((sum, p) => sum + (p.amountInr ?? 0), 0),
    releasedWithoutAmount: released.filter((p) => p.amountInr === null).length,
    mvDecision: mv ? { outcome: mv.outcome, occurredOn: mv.occurred_on } : null,
    overPeriodLimit: periods.length > MAX_SUBVENTION_PERIODS,
  };
}
