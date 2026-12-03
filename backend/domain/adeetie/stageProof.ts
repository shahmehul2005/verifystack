/**
 * Which ADEETIE stage moves need a recorded outcome (ADR 0031).
 *
 * The stage tracker was advisory: any forward step was allowed. Some stages record a
 * decision that someone else made, and the product now holds that decision as an outcome
 * record with its letter or reference (ADR 0028). Moving forward into such a stage
 * requires the record that proves it. The firm's own stages (EoI, IGEA, the three DPR
 * steps) and Closed need none.
 *
 *   DPR_APPROVED   the committee approved the DPR            IG 15(d)
 *   IMPLEMENTATION a lender sanctioned the loan              IG 15(e): work starts after sanction
 *   MV             the MSME gave notice of completion         IG 15(f)
 *   MV_ACCEPTED    the M&V report was accepted                IG 15(g)-(h)
 *   SUBVENTION     the subvention process has started         IG 15(h)
 *
 * The proof is the latest standing record of that type. A later refusal outranks an
 * earlier grant. The rule applies to a forward move into the stage. A move back needs a
 * reason and no proof, and an engagement already past a stage is not moved or re-checked.
 *
 * It decides nothing about whether the decision was right. It checks that a record exists.
 *
 * Pure: no I/O.
 */

import {
  OUTCOME_LABEL,
  OUTCOME_TYPE_NOUN,
  latestStanding,
  type OutcomeRecordLike,
  type OutcomeType,
} from "./outcomes";

export interface StageProof {
  recordType: OutcomeType;
  /** Outcomes of the latest standing record that prove the step. */
  outcomes: readonly string[];
  /** Why the guidelines tie the stage to this record. */
  because: string;
}

export const ADEETIE_STAGE_PROOF: Readonly<Record<string, StageProof>> = {
  DPR_APPROVED: {
    recordType: "committee_decision",
    outcomes: ["approved"],
    because: "The competent committee approves the DPR before the loan is sought (IG 15(d)).",
  },
  IMPLEMENTATION: {
    recordType: "loan_sanction",
    outcomes: ["sanctioned"],
    because: "Implementation starts after the lender sanctions the loan (IG 15(e)).",
  },
  MV: {
    recordType: "completion_notice",
    outcomes: ["notified"],
    because: "M&V follows the enterprise's notice that the project is complete (IG 15(f)).",
  },
  MV_ACCEPTED: {
    recordType: "mv_acceptance",
    outcomes: ["accepted"],
    because: "The stage means the M&V report was approved (IG 15(g)-(h)).",
  },
  SUBVENTION: {
    recordType: "subvention_claim",
    // Any step that shows the process has begun. A rejected claim alone does not.
    outcomes: ["commencement_directed", "claim_lodged", "claim_approved", "released"],
    because: "The subvention starts when BEE directs the lender and claims follow (IG 15(h), 16).",
  },
};

/** The proof a forward move into this stage needs, or null when it needs none. */
export function proofFor(stageId: string): StageProof | null {
  return ADEETIE_STAGE_PROOF[stageId] ?? null;
}

function needText(p: StageProof): string {
  const names = p.outcomes.map((o) => (OUTCOME_LABEL[o] ?? o).toLowerCase());
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return `${OUTCOME_TYPE_NOUN[p.recordType]} record: ${list}`;
}

/** What to tell a person about a stage's requirement, or null when there is none. */
export function describeProof(stageId: string): string | null {
  const p = proofFor(stageId);
  return p ? `Needs a ${needText(p)}.` : null;
}

export type StageEntryCheck = { ok: true } | { ok: false; message: string };

type Row = OutcomeRecordLike & { outcome: string; occurred_on: string; created_at: string };

/**
 * May the engagement move forward into `stageId`, given its outcome records?
 * Pass every record of the engagement, superseded ones included.
 */
export function checkStageEntry(stageId: string, rows: readonly Row[]): StageEntryCheck {
  const p = proofFor(stageId);
  if (!p) return { ok: true };
  const latest = latestStanding(rows, p.recordType);
  if (!latest) {
    return {
      ok: false,
      message: `This stage needs a ${needText(p)} first. None is recorded. ${p.because}`,
    };
  }
  if (!p.outcomes.includes(latest.outcome)) {
    return {
      ok: false,
      message:
        `This stage needs a ${needText(p)}. The latest ${OUTCOME_TYPE_NOUN[p.recordType]} ` +
        `record is "${(OUTCOME_LABEL[latest.outcome] ?? latest.outcome).toLowerCase()}". ${p.because}`,
    };
  }
  return { ok: true };
}
