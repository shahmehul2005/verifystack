import "server-only";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { loadEngagementTriage } from "@verifystack/backend/lib/data/triage";
import { loadTeam } from "@verifystack/backend/lib/data/team";
import { loadPack } from "@verifystack/backend/domain/packs";
import { deriveAutoFactors, type DerivedFactor, type PlanApprovalContext } from "@verifystack/backend/domain/planning/plan";
import { readinessMissing } from "@verifystack/backend/domain/planning/readiness";
import { summariseControls } from "@verifystack/backend/domain/controls/controls";
import { runStreamsFromResult } from "@verifystack/backend/domain/sampling/projection";
import type { Tables } from "@verifystack/backend/lib/supabase/types";

export interface PlanContext {
  auto: DerivedFactor[];
  approval: PlanApprovalContext;
  /** Streams of the latest run, offered as sampling lines. */
  streams: { streamId: string; label: string }[];
}

/** What the plan's assessment and approval read besides the plan itself. Shared by the page and the route. */
export async function loadPlanContext(
  organizationId: string,
  engagement: Pick<Tables<"engagements">, "id" | "scheme" | "pack_id">
): Promise<PlanContext> {
  const db = createServiceClient() ?? (await createServerSupabase());
  if (!db) throw new Error("Supabase is not configured");
  const [triage, team, docsRes, statementRes, controlsRes, runRes, approvedRes] = await Promise.all([
    loadEngagementTriage(organizationId, engagement.id),
    loadTeam(organizationId, engagement),
    db.from("documents").select("slot").eq("engagement_id", engagement.id).eq("organization_id", organizationId),
    db
      .from("reported_statements")
      .select("version, source_document_id")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1),
    db.from("control_tests").select("control_key, result, note, created_at").eq("engagement_id", engagement.id).eq("organization_id", organizationId),
    db
      .from("calculation_runs")
      .select("result")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("method", "GEI")
      .order("created_at", { ascending: false })
      .limit(1),
    db
      .from("verification_plans")
      .select("id")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .limit(1),
  ]);
  if (statementRes.error || controlsRes.error) {
    throw new Error(`Could not load the planning context: ${(statementRes.error ?? controlsRes.error)!.message}. Is migration 0032 applied?`);
  }
  const controls = summariseControls(controlsRes.data ?? []);
  const auto = deriveAutoFactors({
    comparison: { compared: triage.comparisonSummary.compared, disagree: triage.comparisonSummary.disagree },
    controlDeviations: controls.deviations.length,
  });
  const latestStatement = statementRes.data?.[0] ?? null;
  const pack = loadPack(engagement.pack_id);
  // Emission streams only: the output denominator may be sampled (the editor offers it) but is not required.
  const streams = runStreamsFromResult(runRes.data?.[0]?.result ?? null)
    .filter((s) => s.amount > 0 && s.category !== "output")
    .map((s) => ({ streamId: s.streamId, label: s.label }));
  return {
    auto,
    streams,
    approval: {
      teamComplete: team.required ? team.state.status === "complete" : undefined,
      readinessMissing: readinessMissing({
        slots: pack.evidence_slots,
        assignedSlots: (docsRes.data ?? []).map((d) => d.slot),
        statement: { recorded: Boolean(latestStatement), hasSource: Boolean(latestStatement?.source_document_id) },
      }),
      priorApproved: (approvedRes.data ?? []).length > 0,
      runStreams: streams,
    },
  };
}
