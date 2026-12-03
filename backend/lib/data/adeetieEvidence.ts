import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@verifystack/backend/lib/supabase/types";
import { documentFeedsSecPhase } from "@verifystack/backend/domain/adeetie/lifecycle";
import {
  expectedMonthsOf,
  placeBills,
  type BaselineMonthsResult,
  type BillRead,
} from "@verifystack/backend/domain/adeetie/baselineMonths";
import { documentPeriod, type FlatValue } from "@verifystack/backend/domain/registry/annotate";

/**
 * Which months of the baseline year have electricity-bill evidence (ADR 0032).
 *
 * Reads only accepted facts of the engagement's electricity bills that feed the baseline. Every
 * query filters by organisation and engagement, because the service role bypasses row-level
 * security. This reads; it writes nothing.
 */

type Db = SupabaseClient<Database>;

/** A stored value is a bare value or a `{ value }` object, as the SEC run also reads it. */
function unwrap(v: unknown): unknown {
  if (typeof v === "object" && v !== null && "value" in v) return (v as { value: unknown }).value;
  return v;
}

export interface BaselineBillMonths extends BaselineMonthsResult {
  /** The months a complete baseline year holds. Empty when the compliance year is not a financial year. */
  expectedMonths: string[];
}

export async function loadBaselineBillMonths(
  supabase: Db,
  organizationId: string,
  engagementId: string,
  complianceYear: string | null | undefined
): Promise<BaselineBillMonths> {
  const expectedMonths = expectedMonthsOf(complianceYear);

  const { data: docs, error: docErr } = await supabase
    .from("documents")
    .select("id, adeetie_phase")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .eq("doc_type", "electricity_bill");
  if (docErr) throw new Error(docErr.message);

  const billDocIds = (docs ?? [])
    .filter((d) => documentFeedsSecPhase(d.adeetie_phase ?? null, "baseline"))
    .map((d) => d.id as string);
  if (billDocIds.length === 0) {
    return { ...placeBills([]), expectedMonths };
  }

  const { data: facts, error: factErr } = await supabase
    .from("facts")
    .select("id, field_path, value_json, document_id")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId)
    .in("document_id", billDocIds);
  if (factErr) throw new Error(factErr.message);

  const byDoc = new Map<string, { id: string; field_path: string; value_json: unknown }[]>();
  for (const f of facts ?? []) {
    const id = f.document_id as string | null;
    if (!id) continue;
    const list = byDoc.get(id) ?? [];
    list.push({ id: f.id as string, field_path: f.field_path as string, value_json: f.value_json });
    byDoc.set(id, list);
  }

  const bills: BillRead[] = billDocIds.map((documentId) => {
    const rows = byDoc.get(documentId) ?? [];
    const flat: FlatValue[] = rows.map((r) => ({ fieldPath: r.field_path, value: unwrap(r.value_json) }));
    const period = documentPeriod("electricity_bill", flat);
    const known = period && period.status === "known" ? period : null;
    return {
      documentId,
      periodStart: known ? known.start : null,
      periodEnd: known ? known.end : null,
      factIds: rows
        .filter((r) => /(^|\.)(activeEnergy|billingPeriodStart|billingPeriodEnd)$/.test(r.field_path))
        .map((r) => r.id),
    };
  });

  return { ...placeBills(bills), expectedMonths };
}
