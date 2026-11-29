/**
 * The kinds of ADEETIE outcome record, their outcomes and their labels.
 *
 * Constants and types only, with no imports, so a client component can use them without
 * pulling in the validation library. The rules that check a record are in `outcomes.ts`,
 * which re-exports everything here. The database allows the same types and outcome pairs
 * (migration 0031); `outcomes.test.ts` pins that.
 */

export const OUTCOME_TYPES = [
  "committee_decision",
  "loan_sanction",
  "completion_notice",
  "mv_acceptance",
  "subvention_claim",
] as const;
export type OutcomeType = (typeof OUTCOME_TYPES)[number];

/** The outcomes each type can have. The database enforces the same pairs. */
export const OUTCOMES_BY_TYPE = {
  committee_decision: ["approved", "changes_requested", "rejected"],
  loan_sanction: ["sanctioned", "declined"],
  completion_notice: ["notified"],
  mv_acceptance: ["accepted", "returned", "rejected"],
  subvention_claim: ["commencement_directed", "claim_lodged", "claim_approved", "claim_rejected", "released"],
} as const satisfies Record<OutcomeType, readonly string[]>;

export const OUTCOME_TYPE_LABEL: Record<OutcomeType, string> = {
  committee_decision: "Committee decision on the DPR",
  loan_sanction: "Loan sanction",
  completion_notice: "Project completion notice",
  mv_acceptance: "M&V report decision",
  subvention_claim: "Interest subvention",
};

/** How a type reads inside a sentence. Lower-casing the label would turn "DPR" into "dpr". */
export const OUTCOME_TYPE_NOUN: Record<OutcomeType, string> = {
  committee_decision: "committee decision",
  loan_sanction: "loan sanction",
  completion_notice: "completion notice",
  mv_acceptance: "M&V report decision",
  subvention_claim: "subvention record",
};

export const OUTCOME_LABEL: Record<string, string> = {
  approved: "Approved",
  changes_requested: "Changes requested",
  rejected: "Rejected",
  sanctioned: "Sanctioned",
  declined: "Declined",
  notified: "Completion notified",
  accepted: "Accepted",
  returned: "Returned for changes",
  commencement_directed: "Lender directed to begin the subvention",
  claim_lodged: "Claim lodged",
  claim_approved: "Claim approved",
  claim_rejected: "Claim rejected",
  released: "Released",
};

/** Where in the Implementation Guidelines (IG) or Operational Guidelines (OG) the step is. */
export const OUTCOME_SOURCE: Record<OutcomeType, string> = {
  committee_decision: "IG 15(d); OG Institutional Framework (iii)",
  loan_sanction: "IG 15(e)",
  completion_notice: "IG 15(f); OG Implementation Process (ix)",
  mv_acceptance: "IG 15(g)-(h); OG Institutional Framework (iii)",
  subvention_claim: "IG 15(h) and 16",
};

/** Who normally issues it, to help the person filling the form in. Not enforced. */
export const OUTCOME_ISSUER_HINT: Record<OutcomeType, string> = {
  committee_decision: "The committee or body named on the approval letter",
  loan_sanction: "The lending institution",
  completion_notice: "The enterprise that reported the completion",
  mv_acceptance: "BEE, the PMU or the Technical Committee, as the letter names it",
  subvention_claim: "BEE for a direction or approval, the lender for a claim, the nodal bank for a release",
};

/** The outcome that records the step as granted or done, as opposed to refused or returned. */
export const AFFIRMATIVE_OUTCOME: Record<OutcomeType, string> = {
  committee_decision: "approved",
  loan_sanction: "sanctioned",
  completion_notice: "notified",
  mv_acceptance: "accepted",
  subvention_claim: "commencement_directed",
};

export const MIN_CORRECTION_REASON_CHARS = 5;

export function isOutcomeType(value: string): value is OutcomeType {
  return (OUTCOME_TYPES as readonly string[]).includes(value);
}
