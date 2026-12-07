import { notFound } from "next/navigation";
import { ConfigureSupabase, ForbiddenState } from "@/components/states";
import { PageHeader } from "@/components/page-header";
import { getSession, getEngagement } from "@/lib/session";
import { hasCapability } from "@verifystack/backend/lib/auth/capabilities";
import { isSupabaseConfigured } from "@verifystack/backend/lib/supabase/configured";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { loadCalendarGridForEngagement } from "@verifystack/backend/lib/data/calendarStore";
import { previewModeFor } from "@verifystack/backend/domain/intake/preview";
import { CEMENT_STREAMS } from "@verifystack/backend/domain/calendar/streams";
import { CalendarDeskReview } from "./calendar-desk-review";

export const metadata = { title: "Desk Review & Pro Forma Cross-Checks" };

export default async function DeskReviewPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return <ConfigureSupabase />;
  const { id } = await params;
  const session = await getSession();
  if (!session?.organizationId) return <ForbiddenState />;
  if (!hasCapability(session.role, "review.decide")) {
    return <ForbiddenState body="Desk review is for verifiers and the lead verifier." />;
  }

  const engagement = await getEngagement(id, session.organizationId);
  if (!engagement) notFound();

  const supabase = createServiceClient() ?? (await createServerSupabase());
  if (!supabase) return <ConfigureSupabase />;

  const bindingPaths = [...new Set(CEMENT_STREAMS.map((s) => s.calcBindingPath))];
  const [grid, { data: docRows }, { data: factRows }] = await Promise.all([
    loadCalendarGridForEngagement(supabase, id, session.organizationId),
    supabase
      .from("documents")
      .select("id, original_filename, slot, mime_type")
      .eq("engagement_id", id)
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: true }),
    supabase
      .from("facts")
      .select("id, field_path, value_json, unit, source_text")
      .eq("engagement_id", id)
      .eq("organization_id", session.organizationId)
      .in("field_path", bindingPaths),
  ]);

  const documents = (docRows ?? []).map((d) => ({
    id: d.id,
    name: d.original_filename,
    slot: d.slot,
    mimeType: d.mime_type,
    previewMode: previewModeFor(d.mime_type),
  }));
  // One committed fact per binding path; several mean the calculation will refuse to choose, so none is shown.
  const byPath = new Map<string, NonNullable<typeof factRows>>();
  for (const f of factRows ?? []) byPath.set(f.field_path, [...(byPath.get(f.field_path) ?? []), f]);
  const facts = Object.fromEntries(
    [...byPath].filter(([, list]) => list.length === 1).map(([path, [f]]) => [
      path,
      { id: f!.id, value: typeof f!.value_json === "number" ? f!.value_json : Number.isFinite(Number(f!.value_json)) ? Number(f!.value_json) : null, unit: f!.unit, sourceText: f!.source_text },
    ])
  );

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Audit Verification &amp; Reconciliations"
        title="Desk Review &amp; Pro Forma Cross-Checks"
        description="Comprehensive cross-checks between declared sector pro-forma inputs and 12-month primary evidence. Completeness checks, variance thresholds (≤5%), and annual roll-up reconciliations."
      />

      <CalendarDeskReview
        grid={grid}
        engagementId={id}
        documents={documents}
        facts={facts}
      />
    </div>
  );
}
