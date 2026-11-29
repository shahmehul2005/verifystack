/**
 * The two loans an ADEETIE engagement carries (ADR 0029).
 *
 *   Proposed   What the DPR plans: a loan amount, a project cost and an interest rate the
 *              DPR assumes. Held on the engagement (`loan_amount_inr`,
 *              `project_cost_inr`, `sanctioned_interest_rate_pct`). The column named
 *              "sanctioned" predates this split and now holds the DPR's assumed rate.
 *   Sanctioned What a lender sanctioned after the DPR was approved (Implementation
 *              Guidelines 15(d)-(e)). Held as a `loan_sanction` outcome record
 *              (ADR 0028), with the letter attached.
 *
 * The guidelines put the sanction after the DPR's approval, so a DPR cannot have a
 * sanctioned amount to report. Rules AD-ELG003 to AD-ELG005 test both loans.
 *
 * Pure: no I/O.
 */

import { currentOutcomes, type OutcomeRecordLike } from "./outcomes";

/** The fields of a stored outcome record that decide the sanctioned terms. */
export interface SanctionRecordLike extends OutcomeRecordLike {
  outcome: string;
  occurred_on: string;
  created_at: string;
  amount_inr: number | string | null;
  rate_pct: number | string | null;
  reference_no: string | null;
}

/** The terms of the lender's sanction, as recorded. */
export interface SanctionedLoan {
  recordId: string;
  amountInr: number;
  ratePct: number;
  occurredOn: string;
  referenceNo: string | null;
}

/**
 * The sanctioned terms, or null when none stand.
 *
 * Takes the loan sanction records that no later correction replaces, and reads the most
 * recent by the date on the letter (then by the time it was entered). If that record is a
 * sanction, its terms are the sanctioned loan. If it is a decline, there is none: a bank
 * declining after an earlier sanction is the newer fact. Records of other types are ignored.
 *
 * The database requires an amount and a rate on every sanction. A row without them is
 * treated as no sanction instead of guessing.
 */
export function sanctionedLoanFrom(rows: readonly SanctionRecordLike[]): SanctionedLoan | null {
  const sanctions = currentOutcomes(rows).filter((r) => r.record_type === "loan_sanction");
  if (sanctions.length === 0) return null;
  const latest = [...sanctions].sort(
    (a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at)
  )[0]!;
  if (latest.outcome !== "sanctioned") return null;
  if (latest.amount_inr === null || latest.rate_pct === null) return null;
  const amountInr = Number(latest.amount_inr);
  const ratePct = Number(latest.rate_pct);
  if (!Number.isFinite(amountInr) || !Number.isFinite(ratePct) || amountInr <= 0) return null;
  return {
    recordId: latest.id,
    amountInr,
    ratePct,
    occurredOn: latest.occurred_on,
    referenceNo: latest.reference_no,
  };
}
