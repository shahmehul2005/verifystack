import "server-only";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { PlanContentSchema, assessSources, planOptionsForScheme, type PlanContent } from "@verifystack/backend/domain/planning/plan";
import { summariseControls, type ControlsSummary } from "@verifystack/backend/domain/controls/controls";
import {
  evaluateSampling,
  runStreamsFromResult,
  type RunStream,
  type SamplingEvaluation,
} from "@verifystack/backend/domain/sampling/projection";
import type { Tables } from "@verifystack/backend/lib/supabase/types";

export interface TestingContext {
  /** The latest approved plan, which the testing follows. */
  plan: { version: number; content: PlanContent } | null;
  controls: Tables<"control_tests">[];
  samples: Tables<"sample_tests">[];
  controlsSummary: ControlsSummary;
  runStreams: RunStream[];
  sampling: SamplingEvaluation;
  /** Under CCTS, evidence gaps that come from the plan itself: none approved, controls untested. */
  planGaps: string[];
}

/** Everything the testing page and the conclusion need about controls and samples. Fails loud without 0032. */
export async function loadTesting(
  organizationId: string,
  engagement: Pick<Tables<"engagements">, "id" | "scheme">
): Promise<TestingContext> {
  const db = createServiceClient() ?? (await createServerSupabase());
  if (!db) throw new Error("Supabase is not configured");
  const [planRes, controlsRes, samplesRes, runRes] = await Promise.all([
    db
      .from("verification_plans")
      .select("version, content, status")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .order("version", { ascending: false })
      .limit(1),
    db
      .from("control_tests")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    db
      .from("sample_tests")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false }),
    db
      .from("calculation_runs")
      .select("result")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("method", "GEI")
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  for (const [what, res] of [
    ["control tests", controlsRes],
    ["sample tests", samplesRes],
  ] as const) {
    if (res.error) throw new Error(`Could not load ${what}: ${res.error.message}. Is migration 0032 applied?`);
  }
  const planRow = planRes.data?.[0] ?? null;
  const parsedPlan = planRow ? PlanContentSchema.safeParse(planRow.content) : null;
  const plan = planRow && parsedPlan?.success ? { version: planRow.version, content: parsedPlan.data } : null;
  const controls = controlsRes.data ?? [];
  const samples = samplesRes.data ?? [];
  const controlsSummary = summariseControls(controls, plan?.content.controlsToTest ?? []);
  const runStreams = runStreamsFromResult(runRes.data?.[0]?.result ?? null);
  const planned = plan
    ? assessSources(plan.content).map((s) => ({ streamId: s.streamId, label: s.label, sampleSize: s.sampleSize, population: s.population }))
    : [];
  const sampling = evaluateSampling({
    planned,
    tests: samples.map((s) => ({ ...s, reported_value: s.reported_value === null ? null : Number(s.reported_value), verified_value: s.verified_value === null ? null : Number(s.verified_value) })),
    runStreams,
  });
  const planGaps: string[] = [];
  if (planOptionsForScheme(engagement.scheme).requireCctsPlanContents) {
    if (!plan) planGaps.push("No verification plan is approved, so there is no sampling plan to test against (Detailed Procedure 6(8)).");
    if (controlsSummary.untested.length) planGaps.push(`Planned control tests not recorded: ${controlsSummary.untested.join(", ")}.`);
  }
  return { plan, controls, samples, controlsSummary, runStreams, sampling, planGaps };
}
