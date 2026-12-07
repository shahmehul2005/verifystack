import { notFound } from "next/navigation";
import { ConfigureSupabase, ForbiddenState } from "@/components/states";
import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { getSession } from "@/lib/session";
import { hasCapability } from "@verifystack/backend/lib/auth/capabilities";
import { isSupabaseConfigured } from "@verifystack/backend/lib/supabase/configured";
import { getEngagement } from "@/lib/session";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import {
  PlanContentSchema,
  RISK_FACTORS,
  assessPlan,
  assessSources,
  planApprovalBlockers,
  planOptionsForScheme,
  type PlanContent,
} from "@verifystack/backend/domain/planning/plan";
import { formatIst, humanize } from "@/lib/format";
import { PlanEditor, type PlanDraft } from "./plan-editor";
import { AcceptanceForm } from "./acceptance-form";
import { TermsForm } from "./terms-form";
import {
  EngagementTermsSchema,
  defaultTerms,
  evaluateTerms,
  evaluateTermsState,
  termRulesForScheme,
  termsRequired,
  ASSURANCE_LABEL,
  ENGAGEMENT_TYPE_LABEL,
} from "@verifystack/backend/domain/engagements/terms";
import { loadAcceptance } from "@verifystack/backend/lib/data/acceptance";
import { loadPlanContext } from "@verifystack/backend/lib/data/planContext";
import { loadTeam } from "@verifystack/backend/lib/data/team";
import { evaluateTeam, TEAM_ROLE_LABEL } from "@verifystack/backend/domain/team/team";
import { TeamForm } from "./team-form";
import { BoundaryDiagramUpload, BoundaryDiagramView, type BoundaryDiagramDoc } from "./boundary-diagram";
import { BOUNDARY_DIAGRAM_SLOT } from "@verifystack/backend/domain/planning/boundary";
import {
  AcceptanceDeclarationSchema,
  evaluateAcceptance,
} from "@verifystack/backend/domain/engagements/acceptance";

export const metadata = { title: "Verification plan" };

const EMPTY: PlanContent = { factors: [], visits: [] };

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return <ConfigureSupabase />;
  const { id } = await params;
  const session = await getSession();
  if (!session?.organizationId) return <ForbiddenState />;
  if (!hasCapability(session.role, "runs.view")) {
    return <ForbiddenState body="The verification plan is for verifiers and reviewers." />;
  }
  const engagement = await getEngagement(id, session.organizationId);
  if (!engagement) notFound();
  const canManage = hasCapability(session.role, "plan.manage");

  const db = createServiceClient() ?? (await createServerSupabase());
  const { data: versions } = await db!
    .from("verification_plans")
    .select("*")
    .eq("engagement_id", id)
    .eq("organization_id", session.organizationId)
    .order("version", { ascending: false });

  const acceptance = await loadAcceptance(session.organizationId, engagement);
  const latestAcceptance = acceptance.versions[0] ?? null;
  const acceptanceParsed = latestAcceptance ? AcceptanceDeclarationSchema.safeParse(latestAcceptance.content) : null;
  const acceptanceDeclaration = acceptanceParsed?.success ? acceptanceParsed.data : null;
  const acceptanceResult = acceptanceDeclaration ? evaluateAcceptance(acceptanceDeclaration) : null;

  const latest = versions?.[0] ?? null;
  // Engagement terms (ISO 14064-3 5.1): latest version, or a prefill from the programme.
  const { data: termRows } = await db!
    .from("engagement_terms")
    .select("*")
    .eq("engagement_id", id)
    .eq("organization_id", session.organizationId)
    .order("version", { ascending: false });
  const latestTerms = termRows?.[0] ?? null;
  const parsedTerms = latestTerms ? EngagementTermsSchema.safeParse(latestTerms.content) : null;
  const terms = parsedTerms?.success ? parsedTerms.data : null;
  const termsState = evaluateTermsState({ required: termsRequired(engagement.scheme), latest: latestTerms });
  const termsBlockers = terms ? evaluateTerms(terms, engagement.scheme).blockers : [];
  const termRules = termRulesForScheme(engagement.scheme);
  const parsed = latest ? PlanContentSchema.safeParse(latest.content) : null;
  const content = parsed?.success ? parsed.data : EMPTY;
  const [planCtx, team, { data: accountRows }, { data: boundaryRows }] = await Promise.all([
    loadPlanContext(session.organizationId, engagement),
    loadTeam(session.organizationId, engagement),
    db!.from("memberships").select("user_id, display_name, role").eq("organization_id", session.organizationId),
    db!
      .from("documents")
      .select("id, original_filename, mime_type, sha256, created_at")
      .eq("engagement_id", id)
      .eq("organization_id", session.organizationId)
      .eq("slot", BOUNDARY_DIAGRAM_SLOT)
      .order("created_at", { ascending: false }),
  ]);
  const boundaryDocs: BoundaryDiagramDoc[] = (boundaryRows ?? []).map((d) => ({
    id: d.id,
    name: d.original_filename,
    mimeType: d.mime_type,
    sha256: d.sha256,
    uploadedAt: d.created_at,
  }));
  const canUpload = hasCapability(session.role, "documents.upload");
  const auto = planCtx.auto;
  const planOpts = planOptionsForScheme(engagement.scheme);
  const assessment = assessPlan(content, auto, planOpts);
  const blockers = latest ? planApprovalBlockers(content, auto, planOpts, planCtx.approval) : [];
  const sourceRows = assessSources(content);
  const teamResult = team.team ? evaluateTeam(team.team, engagement.scheme, new Date().toISOString().slice(0, 10)) : null;
  const latestTeam = team.versions[0] ?? null;
  const accounts = (accountRows ?? []).map((a) => ({ userId: a.user_id, name: a.display_name ?? humanize(a.role) }));
  const approved = versions?.find((v) => v.status === "approved") ?? null;

  return (
    <>
      <PageHeader
        title="Verification plan"
        description="Decide how hard to look before reading the evidence: rate each risk factor and say why, then see the sampling rate and site-visit recommendation that follow. The approved plan's sampling rate drives bulk accept in the workbench."
        meta={
          latest ? (
            <>
              <Badge tone={latest.status === "approved" ? "ok" : "draft"} dot>
                v{latest.version} {latest.status}
              </Badge>
              <span className="text-xs text-mist-500">{formatIst(latest.created_at)}</span>
            </>
          ) : (
            <Badge tone="draft">No plan yet</Badge>
          )
        }
      />

      {acceptance.required ? (
        <Card className="mb-6">
          <CardHeader
            title="Engagement acceptance"
            description="Before verifying an entity the agency declares impartiality, the contract and the sector scope (ACVA accreditation procedure 5.5, 6.6, 3.5). Sign-off stays closed until a declaration is cleared."
          />
          <CardBody>
            <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px]">
              <Badge tone={acceptance.state.status === "cleared" ? "ok" : "block"} dot>
                {acceptance.state.status === "cleared"
                  ? `v${latestAcceptance?.version} cleared`
                  : acceptance.state.status === "blocked"
                    ? `v${latestAcceptance?.version} blocks sign-off`
                    : "Not recorded"}
              </Badge>
              {latestAcceptance ? (
                <span className="text-mist-600">
                  {latestAcceptance.declared_name} · {formatIst(latestAcceptance.created_at)}
                </span>
              ) : null}
              {acceptanceResult?.safeguarded ? (
                <Badge tone="draft">Threat declared, safeguards recorded</Badge>
              ) : null}
            </div>
            {acceptanceResult && acceptanceResult.blockers.length > 0 ? (
              <Alert tone="warn" title="What blocks this engagement" className="mb-4">
                <ul className="list-disc pl-4">
                  {acceptanceResult.blockers.map((b) => (
                    <li key={b.code}>
                      {b.message} <span className="text-xs text-mist-500">({b.clause})</span>
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            {canManage ? (
              <AcceptanceForm engagementId={id} initial={acceptanceDeclaration ?? {}} />
            ) : (
              <p className="text-[13px] text-mist-600">Only the lead verifier records the declaration.</p>
            )}
            {acceptance.versions.length > 1 ? (
              <ul className="mt-4 divide-y divide-mist-100 text-[13px]">
                {acceptance.versions.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="font-medium">v{v.version}</span>
                    <Badge tone={v.outcome === "cleared" ? "ok" : "block"}>{v.outcome}</Badge>
                    <span className="font-mono text-xs text-mist-500" title={v.content_hash}>
                      {v.content_hash.slice(0, 10)}…
                    </span>
                    <span className="ml-auto text-xs text-mist-500">{formatIst(v.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <Card className="mb-6">
        <CardHeader
          title="Engagement terms"
          description="What this engagement is, agreed before planning (ISO 14064-3 clause 5.1): type, level of assurance, objectives, criteria, scope and materiality. The opinion and its materiality test read the latest version."
        />
        <CardBody>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px]">
            <Badge tone={termsState.status === "complete" ? "ok" : termsState.blocks ? "block" : "neutral"} dot>
              {latestTerms
                ? `v${latestTerms.version} ${latestTerms.outcome === "complete" ? "recorded" : "breaks a programme rule"}`
                : termsState.blocks
                  ? "Not recorded, holds sign-off"
                  : "Not recorded"}
            </Badge>
            {terms ? (
              <span className="text-mist-600">
                {ENGAGEMENT_TYPE_LABEL[terms.engagementType]} · {ASSURANCE_LABEL[terms.levelOfAssurance]} assurance ·{" "}
                {terms.materiality.quantitativePct}% of {terms.materiality.basis === "total" ? "total emissions only" : "total, and of direct and indirect each"}
              </span>
            ) : null}
            {latestTerms ? (
              <span className="text-mist-500">
                {latestTerms.recorded_name} · {formatIst(latestTerms.created_at)}
              </span>
            ) : null}
          </div>
          {termsBlockers.length > 0 ? (
            <Alert tone="warn" title="What the programme does not allow" className="mb-4">
              <ul className="list-disc pl-4">
                {termsBlockers.map((b) => (
                  <li key={b.code}>{b.message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          {canManage ? (
            <TermsForm
              engagementId={id}
              initial={terms ?? defaultTerms(engagement)}
              fixed={{
                engagementType: termRules?.engagementType,
                levelOfAssurance: termRules?.levelOfAssurance,
                maxMaterialityPct: termRules?.maxMaterialityPct,
              }}
            />
          ) : (
            <p className="text-[13px] text-mist-600">Only the lead verifier records the terms.</p>
          )}
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader
          title="Gate-to-gate boundary diagram"
          description="The plant boundary the monitoring plan fixes for the trajectory period, with its sources, source streams, meters and sampling points (CCTS Monitoring Plan template s.5.6.2). Plan the verification against it; a boundary change needs BEE approval before it is reflected."
          actions={canUpload ? <BoundaryDiagramUpload engagementId={id} hasDiagram={boundaryDocs.length > 0} /> : undefined}
        />
        <CardBody>
          {boundaryDocs[0] ? (
            <>
              <BoundaryDiagramView doc={boundaryDocs[0]} />
              {boundaryDocs.length > 1 ? (
                <ul className="mt-4 divide-y divide-mist-100 text-[13px]">
                  {boundaryDocs.map((d, i) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="font-medium">{d.name}</span>
                      {i === 0 ? <Badge tone="ok">Current</Badge> : <Badge>Earlier</Badge>}
                      <span className="font-mono text-xs text-mist-500" title={d.sha256}>
                        {d.sha256.slice(0, 10)}…
                      </span>
                      <a href={`/api/documents/${d.id}/file?download=1`} className="text-xs underline underline-offset-2" download>
                        Download
                      </a>
                      <span className="ml-auto text-xs text-mist-500">{formatIst(d.uploadedAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-[13px] text-mist-600">
              No boundary diagram yet. Add the one from the entity&apos;s approved monitoring plan.
              {canUpload ? "" : " A verifier or the lead verifier can add it."}
            </p>
          )}
        </CardBody>
      </Card>
      <Card className="mb-6">
        <CardHeader
          title="Verification team"
          description={
            team.required
              ? "Team of at least four with a lead verifier, verifiers and a sector expert, and an independent reviewer off the team (ACVA accreditation Table 3, 5.4; Detailed Procedure 6(7), 6(15)). Only the named lead and reviewer form the opinion, review and sign."
              : "The team leader and members for this engagement (ISO 14064-3 A.2.2). Optional for this scheme."
          }
        />
        <CardBody>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px]">
            <Badge tone={team.state.status === "complete" ? "ok" : team.state.blocks ? "block" : "neutral"} dot>
              {latestTeam ? `v${latestTeam.version} ${latestTeam.outcome}` : team.required ? "Not recorded, holds planning and sign-off" : "Not recorded"}
            </Badge>
            {team.team ? (
              <span className="text-mist-600">
                {team.team.members.map((m) => `${m.name} (${TEAM_ROLE_LABEL[m.role]})`).join(" · ")}
              </span>
            ) : null}
          </div>
          {teamResult && teamResult.blockers.length > 0 ? (
            <Alert tone="warn" title="What the team still needs" className="mb-4">
              <ul className="list-disc pl-4">
                {teamResult.blockers.map((b, i) => (
                  <li key={`${b.code}-${i}`}>{b.message}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          {canManage ? (
            <TeamForm engagementId={id} initial={team.team} accounts={accounts} />
          ) : (
            <p className="text-[13px] text-mist-600">Only the lead verifier records the team.</p>
          )}
        </CardBody>
      </Card>

      {planCtx.approval.readinessMissing && planCtx.approval.readinessMissing.length > 0 ? (
        <Alert tone={planOpts.requireCctsPlanContents ? "warn" : "info"} title="The entity's information is not complete yet" className="mb-6">
          {planOpts.requireCctsPlanContents
            ? "Planning can be drafted, but not approved, until the entity has supplied (Detailed Procedure 6(5); ISO 14064-3 4.4.1): "
            : "Before relying on the entity's information, collect: "}
          {planCtx.approval.readinessMissing.join("; ")}.
        </Alert>
      ) : null}

      {sourceRows.length > 0 ? (
        <Card className="mb-6">
          <CardHeader
            title="Data sampling plan"
            description="Records to test per source. Size follows firm policy (10/20/40% of the population by combined risk, at least 3) unless overridden. Record the tests in the Testing section of Fieldwork & testing."
          />
          <CardBody>
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-xs text-mist-500">
                  <th className="py-1">Source</th>
                  <th>Combined risk</th>
                  <th className="text-right">Population</th>
                  <th className="text-right">Sample</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mist-100">
                {sourceRows.map((s) => (
                  <tr key={s.streamId}>
                    <td className="py-1.5">{s.label}</td>
                    <td className="capitalize">{s.combined}</td>
                    <td className="text-right tabular">{s.population}</td>
                    <td className="text-right tabular">
                      {s.sampleSize} <span className="text-xs text-mist-500">{s.sizeSource}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      ) : null}

      {latest ? (
        <Card className="mb-6">
          <CardHeader
            title="Assessment"
            description="Overall risk is the highest rating of any factor. Rates are firm policy defaults, not scheme requirements."
          />
          <CardBody>
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-mist-500">Overall risk</dt>
                <dd className="text-lg font-semibold capitalize">{assessment.overall}</dd>
              </div>
              <div>
                <dt className="text-xs text-mist-500">Review sampling rate</dt>
                <dd className="text-lg font-semibold tabular">
                  {Math.round(assessment.sampleRate * 100)}%
                  <span className="ml-1 text-xs font-normal text-mist-500">{assessment.sampleRateSource}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-mist-500">Site visit</dt>
                <dd className="text-lg font-semibold">
                  {planOpts.siteVisitMandate
                    ? "Required"
                    : assessment.siteVisitRecommended
                      ? content.siteVisitWaiverReason
                        ? "Waived"
                        : "Recommended"
                      : "Not needed"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-mist-500">Approved plan</dt>
                <dd className="text-lg font-semibold">{approved ? `v${approved.version}` : "None"}</dd>
              </div>
            </dl>
            {assessment.siteVisitReasons.length > 0 ? (
              <p className="mt-3 text-[13px] text-mist-600">{assessment.siteVisitReasons.join(" ")}</p>
            ) : null}
            {auto.length > 0 ? (
              <ul className="mt-3 space-y-1 text-[13px] text-mist-700">
                {auto.map((a) => (
                  <li key={a.key}>
                    <Badge tone={a.rating === "high" ? "block" : a.rating === "medium" ? "draft" : "ok"}>
                      {humanize(a.rating)}
                    </Badge>{" "}
                    <span className="font-medium">{a.label}:</span> {a.rationale}
                  </li>
                ))}
              </ul>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {latest?.status === "draft" && blockers.length > 0 ? (
        <Alert tone="warn" title="Before this can be approved" className="mb-6">
          <ul className="list-disc pl-4">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {canManage ? (
        <Card className="mb-6">
          <CardHeader title="Edit plan" description="Saving creates a new version; earlier versions are kept." />
          <CardBody>
            <PlanEditor
              engagementId={id}
              defs={RISK_FACTORS.map((f) => ({ key: f.key, label: f.label, prompt: f.prompt }))}
              initial={content as PlanDraft}
              latestStatus={latest ? latest.status : null}
              canApprove={canManage}
              siteVisitMandatory={Boolean(planOpts.siteVisitMandate)}
              streams={planCtx.streams}
              priorApproved={Boolean(planCtx.approval.priorApproved)}
            />
          </CardBody>
        </Card>
      ) : (
        <Alert tone="info" className="mb-6">
          Only the lead verifier edits and approves the plan. This page shows the latest version.
        </Alert>
      )}

      {versions && versions.length > 0 ? (
        <Card>
          <CardHeader title="Versions" />
          <CardBody>
            <ul className="divide-y divide-mist-100 text-[13px]">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 py-2">
                  <span className="font-medium">v{v.version}</span>
                  <Badge tone={v.status === "approved" ? "ok" : "draft"}>{v.status}</Badge>
                  <span className="text-mist-600 capitalize">{v.overall_risk} risk</span>
                  <span className="text-mist-600 tabular">{Math.round(Number(v.sample_rate) * 100)}% sample</span>
                  <span className="font-mono text-xs text-mist-500" title={v.content_hash}>
                    {v.content_hash.slice(0, 10)}…
                  </span>
                  <span className="ml-auto text-xs text-mist-500">{formatIst(v.created_at)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}
