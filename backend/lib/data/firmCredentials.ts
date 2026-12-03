import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@verifystack/backend/lib/supabase/types";
import type { CredentialInput } from "@verifystack/backend/domain/firm/credentials";
import { isMissingTable } from "./adeetieOutcomes";

/**
 * Reads and writes for firm credentials (migration 0032, ADR 0033). Every query filters by
 * organisation, because the service role bypasses row-level security.
 */

type Db = SupabaseClient<Database>;
export type CredentialDbRow = Tables<"firm_credentials">;

/** The firm's credentials, newest start first, and whether the table is missing. */
export async function listCredentials(
  supabase: Db,
  organizationId: string
): Promise<{ rows: CredentialDbRow[]; missingTable: boolean }> {
  const { data, error } = await supabase
    .from("firm_credentials")
    .select("*")
    .eq("organization_id", organizationId)
    .order("valid_from", { ascending: false });
  if (isMissingTable(error)) return { rows: [], missingTable: true };
  if (error) throw new Error(error.message);
  return { rows: (data ?? []) as CredentialDbRow[], missingTable: false };
}

export async function insertCredential(
  supabase: Db,
  args: { organizationId: string; recordedBy: string; input: CredentialInput }
): Promise<CredentialDbRow> {
  const { input } = args;
  const { data, error } = await supabase
    .from("firm_credentials")
    .insert({
      organization_id: args.organizationId,
      kind: input.kind,
      reference_no: input.referenceNo,
      issuer: input.issuer,
      scope_note: input.scopeNote ?? null,
      valid_from: input.validFrom,
      valid_until: input.validUntil ?? null,
      recorded_by: args.recordedBy,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as CredentialDbRow;
}

/** Remove one of this firm's credentials. Returns the removed row, or null when it is not this firm's. */
export async function deleteCredential(
  supabase: Db,
  organizationId: string,
  id: string
): Promise<CredentialDbRow | null> {
  const { data, error } = await supabase
    .from("firm_credentials")
    .delete()
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("*");
  if (error) throw new Error(error.message);
  return ((data ?? []) as CredentialDbRow[])[0] ?? null;
}
