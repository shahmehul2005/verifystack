import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@verifystack/backend/lib/supabase/types";
import { OutcomeError, type OutcomeInput } from "@verifystack/backend/domain/adeetie/outcomes";
import {
  sanctionedLoanFrom,
  type SanctionRecordLike,
  type SanctionedLoan,
} from "@verifystack/backend/domain/adeetie/loanTerms";

/**
 * Reads and writes for ADEETIE outcome records (migration 0031, ADR 0028).
 *
 * Each function takes the client, so a route passes the service client and a test passes
 * a fake. Every query filters by organisation and engagement: the service role bypasses
 * row-level security, so these filters are what keep one firm's records from another's.
 */

type Db = SupabaseClient<Database>;
export type OutcomeRow = Tables<"adeetie_outcome_records">;

/**
 * True when the error says the table is not there: Postgres 42P01, or PostgREST's
 * PGRST205 for a table missing from its schema cache. This is how the app behaves
 * before migration 0031 has been applied: the page shows a notice instead of failing.
 */
export function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205";
}

/** All records of an engagement, newest first, and whether the table is missing. */
export async function listOutcomes(
  supabase: Db,
  organizationId: string,
  engagementId: string
): Promise<{ rows: OutcomeRow[]; missingTable: boolean }> {
  const { data, error } = await supabase
    .from("adeetie_outcome_records")
    .select("*")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as OutcomeRow[], missingTable: false };
}

/**
 * The loan a lender sanctioned, from the engagement's loan sanction records, or null
 * (none recorded, the latest is a decline, or the table does not exist yet). Which record
 * counts is decided in `sanctionedLoanFrom`.
 */
export async function findSanctionedLoan(
  supabase: Db,
  organizationId: string,
  engagementId: string
): Promise<SanctionedLoan | null> {
  const { rows } = await listOutcomes(supabase, organizationId, engagementId);
  return sanctionedLoanOfRows(rows);
}

/** The sanctioned loan among rows already read. The page has them and does not read twice. */
export function sanctionedLoanOfRows(rows: readonly OutcomeRow[]): SanctionedLoan | null {
  // The table's CHECK keeps record_type to the five known values; the generated type says string.
  return sanctionedLoanFrom(rows as unknown as SanctionRecordLike[]);
}

/** One record of this engagement, or null. */
export async function findOutcome(
  supabase: Db,
  organizationId: string,
  engagementId: string,
  id: string
): Promise<OutcomeRow | null> {
  const { data, error } = await supabase
    .from("adeetie_outcome_records")
    .select("*")
    .eq("id", id)
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as OutcomeRow | null) ?? null;
}

/** Whether a later record already corrects this one. */
export async function isOutcomeCorrected(
  supabase: Db,
  organizationId: string,
  engagementId: string,
  id: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("adeetie_outcome_records")
    .select("id")
    .eq("supersedes_id", id)
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** The letter must be a document of this engagement, in this organisation. */
export async function documentInEngagement(
  supabase: Db,
  organizationId: string,
  engagementId: string,
  documentId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("documents")
    .select("id")
    .eq("id", documentId)
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** The engagement's documents, for choosing the letter. Newest first. */
export async function listLetterCandidates(
  supabase: Db,
  organizationId: string,
  engagementId: string
): Promise<{ id: string; filename: string }[]> {
  const { data, error } = await supabase
    .from("documents")
    .select("id, original_filename, created_at")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []).map((d) => ({ id: d.id as string, filename: d.original_filename as string }));
}

/** How many outcome records cite a document. Zero when the table does not exist yet. */
export async function countOutcomesCitingDocument(
  supabase: Db,
  organizationId: string,
  documentId: string
): Promise<number> {
  const { count, error } = await supabase
    .from("adeetie_outcome_records")
    .select("id", { count: "exact", head: true })
    .eq("document_id", documentId)
    .eq("organization_id", organizationId);
  if (isMissingTable(error)) return 0;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Insert a record. The input has already passed `parseOutcomeInput`. The database
 * checks the same rules and the tenant guard, so a refusal here means a race (a
 * correction made twice, a letter removed meanwhile), and says so.
 */
export async function insertOutcome(
  supabase: Db,
  args: { organizationId: string; engagementId: string; recordedBy: string; input: OutcomeInput }
): Promise<OutcomeRow> {
  const { input } = args;
  const { data, error } = await supabase
    .from("adeetie_outcome_records")
    .insert({
      organization_id: args.organizationId,
      engagement_id: args.engagementId,
      record_type: input.recordType,
      outcome: input.outcome,
      occurred_on: input.occurredOn,
      issuer: input.issuer,
      reference_no: input.referenceNo ?? null,
      document_id: input.documentId ?? null,
      amount_inr: input.amountInr ?? null,
      rate_pct: input.ratePct ?? null,
      period_label: input.periodLabel ?? null,
      note: input.note ?? null,
      supersedes_id: input.supersedesId ?? null,
      recorded_by: args.recordedBy,
    })
    .select("*")
    .single();

  if (error) {
    // 23505: the correction index. 23503: the letter was removed between the check and the insert.
    // 23514: a check or the tenant guard. The messages are ours, but a database message is not shown.
    if (error.code === "23505") {
      throw new OutcomeError("Someone corrected that record first. Reload and try again.");
    }
    if (error.code === "23503") {
      throw new OutcomeError("The attached letter or the record being corrected no longer exists.");
    }
    if (error.code === "23514") {
      throw new OutcomeError("The record does not fit this engagement, so it was not saved.");
    }
    throw new Error(error.message);
  }
  return data as OutcomeRow;
}
