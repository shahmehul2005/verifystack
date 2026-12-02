/**
 * The responsible party's GHG statement, as reported, in versions.
 *
 * Precedence (ADR 0029):
 * - CCTS governs what the statement is and how changes are handled: the entity supplies its GHG
 *   emissions report and pro forma (Detailed Procedure 6(5)); the verifier documents the reasons
 *   for differences between the initial and the final data (6(14)(ii)) and records the changes
 *   made after clarifications (6(16)(iii)).
 * - ISO 14064-3 fills one thing CCTS leaves implicit: the verifier must not compile the entity's
 *   assertion (2006 A.2.3.2), so every version points at the entity's own document.
 *
 * Version 1 is the initial submission. Later versions need a reason and may name the findings
 * that caused them. Nothing here computes emissions; the figures are the entity's.
 */
import { z } from "zod";
import { hashCanonical } from "../canonical";
import type { ReportedStatement } from "../materiality/assess";

export const STATEMENT_KEYS = ["direct", "indirect", "deductions", "total", "output"] as const;
export type StatementKey = (typeof STATEMENT_KEYS)[number];

export const STATEMENT_KEY_LABEL: Record<StatementKey, string> = {
  direct: "Direct emissions (tCO2e)",
  indirect: "Indirect emissions (tCO2e)",
  deductions: "Deductions, e.g. exported electricity (tCO2e)",
  total: "Total emissions (tCO2e)",
  output: "Equivalent output (t)",
};

const figure = z.number().finite().nullable();

/** tCO2e for emissions and deductions, tonnes for output. Null when the statement does not give it. */
export const StatementValuesSchema = z
  .object({ direct: figure, indirect: figure, deductions: figure, total: figure, output: figure })
  .refine((v) => v.total !== null || (v.direct !== null && v.indirect !== null), {
    message: "Give the total, or both direct and indirect emissions.",
  });
export type StatementValues = z.infer<typeof StatementValuesSchema>;

export const MIN_CHANGE_REASON_CHARS = 20;

export const StatementVersionInputSchema = z.object({
  values: StatementValuesSchema,
  sourceDocumentId: z.string().uuid().nullable(),
  sourcePage: z.number().int().positive().nullable(),
  /** Where in the document: "E2 form, Part B", "GHG report table 4". */
  sourceReference: z.string().trim().max(300),
  reason: z.string().trim().max(4000),
  findingIds: z.array(z.string().uuid()).max(100),
});
export type StatementVersionInput = z.infer<typeof StatementVersionInputSchema>;

export class StatementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StatementError";
  }
}

/** A source document is required under CCTS (6(5)); elsewhere it is recorded when given. */
export function statementSourceRequired(scheme: string | null | undefined): boolean {
  return scheme === "CCTS";
}

export function assertStatementVersionAllowed(
  input: StatementVersionInput,
  ctx: { scheme: string | null | undefined; nextVersion: number }
): void {
  if (statementSourceRequired(ctx.scheme) && !input.sourceDocumentId) {
    throw new StatementError(
      "Point the statement at the entity's document (its GHG emissions report or E2 form). The verifier does not compile the entity's figures (Detailed Procedure 6(5); ISO 14064-3 A.2.3.2)."
    );
  }
  if (input.sourceDocumentId && input.sourceReference.length < 2 && input.sourcePage === null) {
    throw new StatementError("Say where in the document the figures are: a page, or a section or table.");
  }
  if (ctx.nextVersion > 1 && input.reason.length < MIN_CHANGE_REASON_CHARS) {
    throw new StatementError(
      `A revised statement needs the reason for the change (at least ${MIN_CHANGE_REASON_CHARS} characters; Detailed Procedure 6(14)(ii)).`
    );
  }
}

export function statementContentHash(input: StatementVersionInput): string {
  return hashCanonical(input);
}

export function toReportedStatement(values: StatementValues): ReportedStatement {
  return { ...values };
}

export interface StatementChange {
  key: StatementKey;
  initial: number | null;
  latest: number | null;
  difference: number | null;
}

/** Differences between the initial and the latest version, for the report (6(14)(ii)). */
export function statementChanges(initial: StatementValues, latest: StatementValues): StatementChange[] {
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return STATEMENT_KEYS.flatMap((key) => {
    const a = initial[key];
    const b = latest[key];
    if (a === b) return [];
    return [{ key, initial: a, latest: b, difference: a !== null && b !== null ? r6(b - a) : null }];
  });
}

export interface StatementVersionRow {
  version: number;
  values: unknown;
  source_document_id: string | null;
  source_page: number | null;
  source_reference: string;
  reason: string;
}

export interface StatementHistory {
  latest: (StatementVersionRow & { parsed: StatementValues }) | null;
  initial: (StatementVersionRow & { parsed: StatementValues }) | null;
  changes: StatementChange[];
  /** Versions whose values could not be read; they are shown, never used. */
  unreadable: number[];
}

/** Rows newest first, as loaded. */
export function statementHistory(rows: StatementVersionRow[]): StatementHistory {
  const unreadable: number[] = [];
  const parsed = rows.flatMap((r) => {
    const p = StatementValuesSchema.safeParse(r.values);
    if (!p.success) {
      unreadable.push(r.version);
      return [];
    }
    return [{ ...r, parsed: p.data }];
  });
  const latest = parsed[0] ?? null;
  const initial = parsed.length ? parsed[parsed.length - 1]! : null;
  return {
    latest,
    initial,
    changes: latest && initial && latest.version !== initial.version ? statementChanges(initial.parsed, latest.parsed) : [],
    unreadable,
  };
}
