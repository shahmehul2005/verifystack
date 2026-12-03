/**
 * ADEETIE outcome records.
 *
 * Between the firm's own passes (IGEA, DPR, M&V) an ADEETIE project depends on
 * decisions other parties make. The Implementation Guidelines (March 2026),
 * section 15, name them:
 *
 *   committee_decision  15(d)  The competent committee reviews and approves the DPR;
 *                              BEE informs the MSME and the auditing agency.
 *   loan_sanction       15(e)  The MSME applies to a financial institution, which
 *                              sanctions (or declines) the loan.
 *   completion_notice   15(f)  The MSME implements the measures and informs the PMU
 *                              on completion. (OG Implementation Process (ix): the
 *                              completion certificate goes to the lender and the PMU.)
 *   mv_acceptance       15(g)  The M&V report goes to the PMU for review, and the
 *                              Technical Committee accepts MRV reports.
 *   subvention_claim    15(h)  BEE/PMU direct the lender to start the subvention; the
 *                      and 16  lender lodges quarterly claims, which BEE approves and
 *                              the nodal bank releases.
 *
 * None of those parties has a VerifyStack account. The firm records each outcome,
 * with the reference on the letter or the letter itself. The table is append-only
 * (migration 0031, ADR 0028). A wrong entry is corrected by a new record that names
 * the one it replaces.
 *
 * A record is a fact about what someone else decided. It is not a verification and
 * feeds no calculation, rule or stage. This module validates what a person typed
 * and decides which records still count; it does not judge whether a decision was
 * right.
 *
 * Pure: no I/O, and "today" is passed in.
 */

import { z } from "zod";
import {
  MIN_CORRECTION_REASON_CHARS,
  OUTCOMES_BY_TYPE,
  OUTCOME_LABEL,
  OUTCOME_TYPES,
  OUTCOME_TYPE_LABEL,
  OUTCOME_TYPE_NOUN,
  type OutcomeType,
} from "./outcomeTypes";

export * from "./outcomeTypes";

export class OutcomeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutcomeError";
  }
}

/** Calendar date, ISO form, and a real day (not 2026-02-31). */
function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** Today's date in India, as YYYY-MM-DD. The scheme's dates are Indian dates. */
export function todayInIndia(now: Date): string {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const OutcomeInputSchema = z.object({
  recordType: z.enum(OUTCOME_TYPES, { error: "Choose what kind of record this is." }),
  outcome: z.string({ error: "Choose the outcome." }).trim().min(1, "Choose the outcome."),
  occurredOn: z
    .string({ error: "Give the date on the document." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Give the date as it is printed on the document, as YYYY-MM-DD."),
  issuer: z
    .string({ error: "Say who decided or did this." })
    .trim()
    .min(2, "Say who decided or did this.")
    .max(200, "The issuer is too long."),
  referenceNo: z.string().trim().min(1).max(100, "The reference is too long.").optional(),
  documentId: z.uuid({ error: "That is not a valid document." }).optional(),
  amountInr: z
    .number({ error: "The amount must be a number." })
    .positive("The amount must be more than zero.")
    .max(1e12, "That amount is too large.")
    .optional(),
  ratePct: z
    .number({ error: "The rate must be a number." })
    .gt(0, "The rate must be more than zero.")
    .max(100, "The rate is a percentage, so it cannot exceed 100.")
    .optional(),
  periodLabel: z.string().trim().min(1).max(40, "The period is too long.").optional(),
  note: z.string().trim().max(1000, "The note is too long.").optional(),
  supersedesId: z.uuid({ error: "That is not a valid record." }).optional(),
});

export type OutcomeInput = z.infer<typeof OutcomeInputSchema>;

/** How each field is named to a person. */
const FIELD_NAME: Record<string, string> = {
  recordType: "kind of record",
  outcome: "outcome",
  occurredOn: "date",
  issuer: "issuer",
  referenceNo: "reference",
  documentId: "attached letter",
  amountInr: "amount",
  ratePct: "interest rate",
  periodLabel: "claim period",
  note: "note",
  supersedesId: "record being corrected",
};

/** A form sends empty strings and nulls for fields left blank. They mean "not given". */
function dropBlanks(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).filter(
      ([, v]) => !(v === null || v === undefined || (typeof v === "string" && v.trim() === ""))
    )
  );
}

/**
 * Check what a person entered and return it in clean form. Throws `OutcomeError`
 * with a message to show them. Every rule here is also a database constraint
 * (migration 0031), so a record that gets past this cannot be refused there for a
 * reason the person was not told.
 */
export function parseOutcomeInput(raw: unknown, today: string): OutcomeInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new OutcomeError("Fill in the record before saving it.");
  }
  const parsed = OutcomeInputSchema.safeParse(dropBlanks(raw));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    // A field with no message of its own gets the library's wording. Say which field instead.
    if (!issue || /^Invalid input/.test(issue.message)) {
      const field = FIELD_NAME[String(issue?.path[0])] ?? "record";
      throw new OutcomeError(`Check the ${field}: it is not in a form that can be saved.`);
    }
    throw new OutcomeError(issue.message);
  }
  const input = parsed.data;
  const noun = OUTCOME_TYPE_NOUN[input.recordType];

  if (!(OUTCOMES_BY_TYPE[input.recordType] as readonly string[]).includes(input.outcome)) {
    throw new OutcomeError(`"${OUTCOME_LABEL[input.outcome] ?? input.outcome}" is not an outcome of a ${noun}.`);
  }
  if (!isRealDate(input.occurredOn)) {
    throw new OutcomeError("That is not a real date.");
  }
  if (input.occurredOn > today) {
    throw new OutcomeError("The date is in the future. Give the date printed on the document.");
  }
  if (!input.referenceNo && !input.documentId) {
    throw new OutcomeError("Give the reference printed on the letter, attach the letter, or both. A record needs one of them.");
  }

  const isType = (t: OutcomeType) => input.recordType === t;
  if (input.amountInr !== undefined && !isType("loan_sanction") && !isType("subvention_claim")) {
    throw new OutcomeError(`A ${noun} has no amount. Leave it blank.`);
  }
  if (input.ratePct !== undefined && !isType("loan_sanction")) {
    throw new OutcomeError(`A ${noun} has no interest rate. Leave it blank.`);
  }
  if (input.periodLabel !== undefined && !isType("subvention_claim")) {
    throw new OutcomeError(`A ${noun} has no claim period. Leave it blank.`);
  }

  if (isType("loan_sanction") && input.outcome === "sanctioned") {
    if (input.amountInr === undefined) throw new OutcomeError("A sanction states the sanctioned amount.");
    if (input.ratePct === undefined) throw new OutcomeError("A sanction states the sanctioned interest rate.");
  }
  if (isType("subvention_claim") && input.outcome !== "commencement_directed" && input.periodLabel === undefined) {
    throw new OutcomeError('Name the period the claim covers, for example "Q3 FY2027-28".');
  }

  if (input.supersedesId !== undefined && (input.note ?? "").length < MIN_CORRECTION_REASON_CHARS) {
    throw new OutcomeError("Say why this record corrects the earlier one.");
  }
  return input;
}

/** The fields of a stored record that the rules below read. */
export interface OutcomeRecordLike {
  id: string;
  record_type: OutcomeType;
  supersedes_id: string | null;
}

/** Ids of records that a later record replaces. */
export function supersededIds(rows: readonly Pick<OutcomeRecordLike, "supersedes_id">[]): Set<string> {
  return new Set(rows.map((r) => r.supersedes_id).filter((id): id is string => id !== null));
}

/** The records that still stand: everything not replaced by a later correction. */
export function currentOutcomes<T extends OutcomeRecordLike>(rows: readonly T[]): T[] {
  const gone = supersededIds(rows);
  return rows.filter((r) => !gone.has(r.id));
}

/**
 * The latest standing record of a type: among records no later correction replaces,
 * the most recent by the date on the letter, then by the time it was entered. Null
 * when there is none. A later refusal therefore outranks an earlier grant, which is
 * the newer fact.
 */
export function latestStanding<
  T extends OutcomeRecordLike & { occurred_on: string; created_at: string },
>(rows: readonly T[], type: OutcomeType): T | null {
  const ofType = currentOutcomes(rows).filter((r) => r.record_type === type);
  if (ofType.length === 0) return null;
  return [...ofType].sort(
    (a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at)
  )[0]!;
}

/**
 * May `input` correct `target`? The target must be a record of this engagement, of the
 * same type, and not already replaced. The database refuses the same cases.
 */
export function assertCanCorrect(
  target: OutcomeRecordLike | null | undefined,
  input: Pick<OutcomeInput, "recordType">,
  alreadyCorrected: boolean
): void {
  if (!target) throw new OutcomeError("The record to correct was not found on this engagement.");
  if (target.record_type !== input.recordType) {
    throw new OutcomeError("A correction must be the same kind of record as the one it replaces.");
  }
  if (alreadyCorrected) {
    throw new OutcomeError("That record has already been corrected. Correct the newer record instead.");
  }
}

/** One line for a timeline or an audit entry. */
export function describeOutcome(row: { record_type: OutcomeType; outcome: string }): string {
  return `${OUTCOME_TYPE_LABEL[row.record_type]}: ${OUTCOME_LABEL[row.outcome] ?? row.outcome}`;
}
