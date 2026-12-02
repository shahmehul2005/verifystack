import "server-only";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import type { Tables } from "@verifystack/backend/lib/supabase/types";
import {
  EngagementTermsSchema,
  evaluateTermsState,
  termsRequired,
  type EngagementTerms,
  type TermsState,
} from "@verifystack/backend/domain/engagements/terms";
import { classifyFinding, type ClassifiedFinding } from "@verifystack/backend/domain/findings/classify";
import {
  assessMateriality,
  recalculationFromRun,
  statementFromDeclared,
  STATEMENT_PATHS,
  type MaterialityAssessment,
  type ReportedStatement,
} from "@verifystack/backend/domain/materiality/assess";
import {
  assessmentHash,
  evaluateOpinionState,
  opinionGuidance,
  opinionRequired,
  type OpinionGuidance,
  type OpinionState,
} from "@verifystack/backend/domain/opinion/opinion";
import { statementHistory, statementSourceRequired, type StatementHistory } from "@verifystack/backend/domain/statement/reported";
import { loadTesting, type TestingContext } from "@verifystack/backend/lib/data/testing";

export interface ConclusionContext {
  terms: { latest: Tables<"engagement_terms"> | null; parsed: EngagementTerms | null; state: TermsState };
  statement: ReportedStatement;
  statementNotes: string[];
  /** Versions of the reported statement (migration 0032). Null history means the older declared values were used. */
  statementHistory: StatementHistory;
  statementVersions: Tables<"reported_statements">[];
  testing: TestingContext;
  run: { id: string; inputHash: string; createdAt: string } | null;
  findings: ClassifiedFinding[];
  assessment: MaterialityAssessment;
  assessmentHash: string;
  guidance: OpinionGuidance;
  opinion: { latest: Tables<"opinions"> | null; state: OpinionState };
}

/**
 * Everything the opinion depends on, loaded and computed in one place so the sign-off page, the
 * opinion route and the sign-off gate cannot disagree about it.
 */
export async function loadConclusion(
  organizationId: string,
  engagement: Pick<Tables<"engagements">, "id" | "scheme">
): Promise<ConclusionContext> {
  const db = createServiceClient() ?? (await createServerSupabase());
  if (!db) throw new Error("Supabase is not configured");
  const [termsRes, declaredRes, runRes, findingsRes, opinionRes, statementRes, testing] = await Promise.all([
    db
      .from("engagement_terms")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1),
    db
      .from("declared_values")
      .select("field_path, value_json, unit")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .in("field_path", Object.values(STATEMENT_PATHS)),
    db
      .from("calculation_runs")
      .select("id, input_hash, result, created_at")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("method", "GEI")
      .order("created_at", { ascending: false })
      .limit(1),
    db
      .from("findings")
      .select(
        "id, rule_id, title, severity, state, magnitude, finding_kind, request_type, emission_category, magnitude_tco2e, corrected"
      )
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId),
    db
      .from("opinions")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1),
    db
      .from("reported_statements")
      .select("*")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false }),
    loadTesting(organizationId, engagement),
  ]);

  // Fail loud: a missing table or column (migration 0031 not applied) must not read as "no findings".
  for (const [what, res] of [
    ["engagement terms", termsRes],
    ["reported statement", declaredRes],
    ["calculation runs", runRes],
    ["findings", findingsRes],
    ["opinions", opinionRes],
    ["reported statement versions", statementRes],
  ] as const) {
    if (res.error) {
      throw new Error(`Could not load ${what} for the conclusion: ${res.error.message}. Is migration 0031 applied?`);
    }
  }
  const latestTerms = termsRes.data?.[0] ?? null;
  const parsedTerms = latestTerms ? EngagementTermsSchema.safeParse(latestTerms.content) : null;
  const terms = parsedTerms?.success ? parsedTerms.data : null;
  const termsState = evaluateTermsState({ required: termsRequired(engagement.scheme), latest: latestTerms });

  const statementNotes: string[] = [];
  const statementVersions = statementRes.data ?? [];
  const history = statementHistory(statementVersions);
  // The versioned statement (0032) wins. The older declared values are read only when no version exists.
  const statement = history.latest
    ? { ...history.latest.parsed }
    : statementFromDeclared(
        (declaredRes.data ?? []) as { field_path: string; value_json: unknown; unit: string | null }[],
        statementNotes
      );
  if (!history.latest && (statement.total !== null || statement.direct !== null)) {
    statementNotes.push("The reported statement comes from declared values with no source document. Record it as a statement version.");
  }
  if (history.unreadable.length) statementNotes.push(`Statement version(s) ${history.unreadable.join(", ")} could not be read and are ignored.`);
  const sourceMissing =
    statementSourceRequired(engagement.scheme) && (statement.total !== null || statement.direct !== null) && !history.latest?.source_document_id;
  const runRow = runRes.data?.[0] ?? null;
  const recalculation = runRow ? recalculationFromRun(runRow.result) : null;
  const findings = (findingsRes.data ?? []).map((f) => classifyFinding(f as Parameters<typeof classifyFinding>[0]));

  const assessment = assessMateriality({
    terms: terms && termsState.status === "complete" ? terms.materiality : null,
    statement,
    recalculation,
    findings,
    projected: testing.sampling.projected,
    insufficientEvidence: [...testing.planGaps, ...testing.sampling.insufficientEvidence],
    controlDeviations: testing.controlsSummary.deviations,
  });
  assessment.notes.push(...statementNotes);
  if (sourceMissing) {
    assessment.missing.push(
      "The reported statement does not point at the entity's document (Detailed Procedure 6(5); ISO 14064-3 A.2.3.2). Record a statement version with its source."
    );
    assessment.ready = false;
  }
  const hash = assessmentHash(assessment, {
    runInputHash: runRow?.input_hash ?? null,
    termsHash: latestTerms?.content_hash ?? null,
  });
  const guidance = opinionGuidance(assessment);
  const latestOpinion = opinionRes.data?.[0] ?? null;
  const opinionState = evaluateOpinionState({
    required: opinionRequired(engagement.scheme),
    latest: latestOpinion,
    currentAssessmentHash: hash,
    guidance,
  });

  return {
    terms: { latest: latestTerms, parsed: terms, state: termsState },
    statement,
    statementNotes,
    statementHistory: history,
    statementVersions,
    testing,
    run: runRow ? { id: runRow.id, inputHash: runRow.input_hash, createdAt: runRow.created_at } : null,
    findings,
    assessment,
    assessmentHash: hash,
    guidance,
    opinion: { latest: latestOpinion, state: opinionState },
  };
}
