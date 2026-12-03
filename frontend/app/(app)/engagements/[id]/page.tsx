import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ClipboardList,
  FileText,
  Flag,
  Layers,
  Lightbulb,
  ListChecks,
  MapPin,
  Package,
  PenLine,
  ShieldCheck,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { ConfigureSupabase, EmptyState, ForbiddenState } from "@/components/states";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Card, CardBody, SectionTitle } from "@/components/ui/card";
import { Stepper } from "@/components/ui/stepper";
import { AdeetiePhasePanel } from "@/components/adeetie/phase-panel";
import { AdeetieReportLinks } from "@/components/adeetie/report-links";
import { AdvancePhaseButton } from "@/components/adeetie/advance-phase-button";
import { MeasuresPanel, type MeasureRow } from "@/components/adeetie/measures-panel";
import { DprFinanceForm } from "@/components/adeetie/dpr-finance-form";
import { SavingsPanel, type SavingsRunView } from "@/components/adeetie/savings-panel";
import {
  ADEETIE_MIN_SAVINGS_PCT,
  pickSecRuns,
  safeAssessSavings,
  type RunRow,
} from "@/components/adeetie/sec";
import { getSession } from "@/lib/session";
import { hasCapability, engagementLinksForRole } from "@verifystack/backend/lib/auth/capabilities";
import { isSupabaseConfigured } from "@verifystack/backend/lib/supabase/configured";
import { getEngagement } from "@/lib/session";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { loadPack, canStartWork } from "@verifystack/backend/domain/packs";
import {
  STATUS_LABEL,
  ENGAGEMENT_STATUSES,
  nextAdeetiePhase,
  type AdeetiePhase,
  type Status,
} from "@verifystack/backend/domain/engagements/status";
import {
  phaseAdvanceBlockers,
  projectSavingsFromMeasures,
} from "@verifystack/backend/domain/adeetie/lifecycle";
import { MIN_ENERGY_SAVINGS_PCT } from "@verifystack/backend/domain/packs/adeetie";
import { openBlockFindings } from "@verifystack/backend/domain/signoff/guards";
import { suggestEcmsForEngagement } from "@verifystack/backend/lib/data/ecm";
import { EcmSuggestions } from "@/components/ecm/suggestions";
import { formatIst } from "@/lib/format";
import { StageTracker, type StageEventRow } from "@/components/engagement/stage-tracker";
import { stagePhaseMismatch } from "@verifystack/backend/domain/stages/stages";
import { checkStageEntry, proofFor } from "@verifystack/backend/domain/adeetie/stageProof";
import { summarizeSubvention } from "@verifystack/backend/domain/adeetie/subvention";
import { SubventionPanel } from "@/components/adeetie/subvention-panel";
import {
  OutcomesPanel,
  type LetterOption,
  type OutcomeRecordView,
} from "@/components/adeetie/outcomes-panel";
import {
  listLetterCandidates,
  listOutcomes,
  sanctionedLoanOfRows,
} from "@verifystack/backend/lib/data/adeetieOutcomes";
import type { OutcomeType } from "@verifystack/backend/domain/adeetie/outcomeTypes";


const NEXT_SECTION: Record<Status, string | null> = {
  setup: "documents",
  intake: "documents",
  review: "workbench",
  calc: "runs",
  findings: "findings",
  signoff: "signoff",
  submitted: null,
};

const SECTION_COPY: Record<string, { icon: LucideIcon; body: string; next: string }> = {
  documents: {
    icon: FileText,
    body: "Upload bills, invoices and logs; run extraction.",
    next: "upload and extract the plant's evidence.",
  },
  workbench: {
    icon: ListChecks,
    body: "Check each extracted value against its source page.",
    next: "review extracted values against the evidence.",
  },
  facts: {
    icon: BookOpen,
    body: "Accepted values with their provenance.",
    next: "check the accepted facts.",
  },
  runs: {
    icon: Calculator,
    body: "Run the versioned calculation engine.",
    next: "run the calculation.",
  },
  findings: {
    icon: Flag,
    body: "Reconciliation findings, citations and CAR drafts.",
    next: "resolve findings before sign-off.",
  },
  ecm: {
    icon: Lightbulb,
    body: "Measures matched from the ECM library.",
    next: "review suggested measures.",
  },
  signoff: {
    icon: PenLine,
    body: "Lead verifier, then an independent reviewer.",
    next: "complete both sign-offs.",
  },
  plan: {
    icon: ClipboardList,
    body: "Risk ratings, sampling rate and the verification plan.",
    next: "approve the verification plan.",
  },
  "desk-review": {
    icon: Layers,
    body: "Cross-check the documents against each other and the clauses.",
    next: "run the desk review and resolve the checks.",
  },
  fieldwork: {
    icon: MapPin,
    body: "Site visits and observations captured on the day.",
    next: "record the site visit.",
  },
  "technical-review": {
    icon: ShieldCheck,
    body: "The independent reviewer's approval before sign-off.",
    next: "record the technical review.",
  },
  package: {
    icon: Package,
    body: "Everything to hand over, in one verifiable ZIP.",
    next: "download the submission package.",
  },
};

function readPhase(engagement: unknown): AdeetiePhase {
  const value = (engagement as { adeetie_phase?: unknown }).adeetie_phase;
  return value === "DPR" || value === "MV" ? value : "IGEA";
}

export default async function EngagementHome({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) return <ConfigureSupabase />;
  const { id } = await params;
  const session = await getSession();
  if (!session?.organizationId) return <ForbiddenState />;
  const engagement = await getEngagement(id, session.organizationId);
  if (!engagement) notFound();
  const pack = loadPack(engagement.pack_id);
  const runnable = canStartWork(pack);
  const isAdeetie = engagement.scheme === "ADEETIE";
  const phase = readPhase(engagement);
  const position = { status: engagement.status as Status, phase };

  /**
   * The lifecycle panels expose calculation results, costed measures and loan
   * figures — P5 to P7 material. Firm administration does not carry those
   * capabilities, so the queries behind them are skipped rather than rendered
   * and hidden.
   */
  const canViewAdeetie = isAdeetie && hasCapability(session.role, "adeetie.view");

  let secSet = pickSecRuns([]);
  let measures: MeasureRow[] = [];
  let blockers: string[] = [];
  let missingLifecycleTable = false;
  let savingsRun: SavingsRunView | null = null;
  let stageEvents: StageEventRow[] = [];

  const canOperateAdeetie = hasCapability(session.role, "adeetie.operate");
  const canViewEcm = hasCapability(session.role, "adeetie.view");
  const supabase = createServiceClient() ?? (await createServerSupabase());

  // Independent remote reads in parallel. Same results as the previous
  // sequential chain; only the wait order changes.
  const [adeetieBundle, savingsRow, stageRows, outcomeBundle] = await Promise.all([
    canViewAdeetie && supabase
      ? Promise.all([
          supabase
            .from("calculation_runs")
            .select("*")
            .eq("engagement_id", id)
            .eq("organization_id", session.organizationId)
            .order("created_at", { ascending: false }),
          supabase
            .from("adeetie_measures")
            .select("*")
            .eq("engagement_id", id)
            .eq("organization_id", session.organizationId)
            .order("created_at", { ascending: true }),
          supabase
            .from("findings")
            .select("id, severity, state")
            .eq("engagement_id", id)
            .eq("organization_id", session.organizationId),
        ]).then(([runsRes, measuresRes, findingsRes]) => ({
          runs: runsRes.data ?? [],
          measuresRes,
          findings: findingsRes.data ?? [],
        }))
      : Promise.resolve(null),
    canViewAdeetie && supabase
      ? supabase
          .from("savings_dpr_runs")
          .select("input_hash, result, created_at")
          .eq("engagement_id", id)
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .limit(1)
          .then(({ data }) => data?.[0] ?? null)
      : Promise.resolve(null),
    canViewAdeetie && pack.stages?.length && supabase
      ? supabase
          .from("engagement_stage_events")
          .select("*")
          .eq("engagement_id", id)
          .eq("organization_id", session.organizationId)
          .order("created_at", { ascending: false })
          .limit(5)
          .then(({ data }) => data ?? [])
      : Promise.resolve(
          [] as {
            id: string;
            from_stage: string | null;
            to_stage: string;
            direction: string;
            note: string | null;
            created_at: string;
          }[]
        ),
    // Outcome records (ADR 0028). The table arrives with migration 0031, which is applied
    // separately, so a missing table is reported to the panel, not thrown.
    canViewAdeetie && supabase
      ? Promise.all([
          listOutcomes(supabase, session.organizationId, id),
          listLetterCandidates(supabase, session.organizationId, id),
        ]).then(([outcomes, letters]) => ({ ...outcomes, letters }))
      : Promise.resolve(null),
  ]);

  // Reuse the engagement (and ADEETIE runs when already loaded) so ECM does not
  // repeat those round trips. Matching and styling behaviour is unchanged.
  const ecmPayload = canViewEcm
    ? await suggestEcmsForEngagement(id, session.organizationId, {
        style: false,
        engagement,
        runRows: adeetieBundle
          ? adeetieBundle.runs.map((r) => ({
              result: (r as { result: unknown }).result,
              created_at: (r as { created_at: string }).created_at,
            }))
          : undefined,
      })
    : null;

  if (adeetieBundle) {
    const { runs, measuresRes, findings } = adeetieBundle;
    const measureRows = measuresRes.error ? [] : (measuresRes.data ?? []);
    missingLifecycleTable = Boolean(measuresRes.error);
    secSet = pickSecRuns(runs as RunRow[]);
    measures = measureRows as MeasureRow[];

    let projected = null;
    const baseline = secSet.baseline?.result;
    if (baseline && measures.length > 0) {
      try {
        projected = projectSavingsFromMeasures(
          baseline.totalEnergy,
          measures.map((m) => ({
            projectedAnnualSaving: Number(m.projected_annual_saving),
            savingUnit: m.saving_unit,
          })),
          pack.sec_config?.minSavingsPct ?? MIN_ENERGY_SAVINGS_PCT
        );
      } catch {
        projected = null;
      }
    }
    blockers = phaseAdvanceBlockers({
      position,
      hasBaselineSec:
        Boolean(secSet.baseline) ||
        runs.some((r) => (r as { sec_phase?: string }).sec_phase === "baseline"),
      openBlockCount: openBlockFindings(findings).length,
      measureCount: measures.length,
      loanAmountINR: engagement.loan_amount_inr,
      projectCostINR: engagement.project_cost_inr,
      projected,
    });
  }
  if (savingsRow) {
    savingsRun = {
      inputHash: savingsRow.input_hash,
      createdAt: savingsRow.created_at,
      result: savingsRow.result as unknown as SavingsRunView["result"],
    };
  }
  stageEvents = stageRows.map((e) => ({
    id: e.id,
    from: e.from_stage,
    to: e.to_stage,
    direction: e.direction as StageEventRow["direction"],
    note: e.note,
    at: formatIst(e.created_at, false),
  }));

  const letters: LetterOption[] = outcomeBundle?.letters ?? [];
  const letterNames = new Map(letters.map((l) => [l.id, l.filename]));
  const correctedBy = new Map<string, string>();
  for (const r of outcomeBundle?.rows ?? []) {
    if (r.supersedes_id) correctedBy.set(r.supersedes_id, r.id);
  }
  const outcomeRecords: OutcomeRecordView[] = (outcomeBundle?.rows ?? []).map((r) => ({
    id: r.id,
    recordType: r.record_type as OutcomeType,
    outcome: r.outcome,
    occurredOn: r.occurred_on,
    issuer: r.issuer,
    referenceNo: r.reference_no,
    documentId: r.document_id,
    documentName: r.document_id ? (letterNames.get(r.document_id) ?? null) : null,
    amountInr: r.amount_inr === null ? null : Number(r.amount_inr),
    ratePct: r.rate_pct === null ? null : Number(r.rate_pct),
    periodLabel: r.period_label,
    note: r.note,
    supersedesId: r.supersedes_id,
    correctedById: correctedBy.get(r.id) ?? null,
    recordedAt: formatIst(r.created_at, false),
  }));

  const sanctionedLoan = sanctionedLoanOfRows(outcomeBundle?.rows ?? []);

  // The next stage may need an outcome record that is not there yet (ADR 0031).
  const stageList = pack.stages ?? [];
  const nextStageId = stageList[stageList.findIndex((s) => s.id === engagement.stage) + 1]?.id;
  let nextBlockedReason: string | null = null;
  if (canViewAdeetie && nextStageId && proofFor(nextStageId)) {
    if (outcomeBundle?.missingTable) {
      nextBlockedReason =
        "This stage needs an outcome record, and outcome records are not available yet. Apply migration 0031 first.";
    } else {
      const check = checkStageEntry(
        nextStageId,
        (outcomeBundle?.rows ?? []) as unknown as Parameters<typeof checkStageEntry>[1]
      );
      if (!check.ok) nextBlockedReason = check.message;
    }
  }

  const savings = safeAssessSavings(
    secSet,
    pack.sec_config?.minSavingsPct ?? ADEETIE_MIN_SAVINGS_PCT
  );
  const nextPhase = isAdeetie ? nextAdeetiePhase(phase) : null;
  const savingUnit = pack.sec_config?.reportingEnergyUnit ?? "GJ";
  const financeLocked = phase === "MV" || !canOperateAdeetie;
  const tiles = engagementLinksForRole(session.role, engagement.scheme);

  const status = engagement.status as Status;
  const nextSlug = NEXT_SECTION[status];
  const nextTile = nextSlug ? tiles.find((t) => t.slug === nextSlug) : undefined;

  return (
    <>
      <PageHeader
        kicker={`${engagement.scheme} · ${engagement.sector_or_cluster}`}
        title={engagement.client_name}
        description={[engagement.plant_name, `Compliance year ${engagement.compliance_year}`]
          .filter(Boolean)
          .join(" · ")}
        meta={
          <>
            <Badge tone={status === "submitted" ? "ok" : "ink"} dot>
              {STATUS_LABEL[engagement.status]}
            </Badge>
            <span className="text-xs text-mist-500">
              Pack <span className="font-mono">{engagement.pack_id}</span> v{engagement.pack_version}
            </span>
            <span aria-hidden className="text-mist-300">·</span>
            <span className="text-xs text-mist-500">Opened {formatIst(engagement.created_at)}</span>
          </>
        }
        actions={
          runnable && hasCapability(session.role, "documents.upload") ? (
            <Link href={`/engagements/${id}/documents`} className={buttonVariants()}>
              <Upload />
              Open intake
            </Link>
          ) : !runnable ? (
            <Badge tone="draft">Not yet available for this pack</Badge>
          ) : undefined
        }
      />
      {missingLifecycleTable ? (
        <Alert tone="warn" title="Database update needed" className="mb-6">
          Run <span className="font-mono">backend/supabase/migrations/0008_adeetie_lifecycle.sql</span>{" "}
          in the Supabase SQL editor. IGEA → DPR → M&amp;V measures, per-pass sign-off and evidence
          tagging need that table.
        </Alert>
      ) : null}
      {!runnable ? (
        <div className="mb-6">
          <EmptyState
            title="This pack is not runnable yet"
            body="You can keep this engagement in setup. Intake, extraction and calculation open once the methodology pack is complete."
          />
        </div>
      ) : null}

      <Card className="mb-6">
        <CardBody className="px-4 py-6 sm:px-8">
          <Stepper
            label="Engagement progress"
            current={status}
            steps={ENGAGEMENT_STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s] }))}
          />
        </CardBody>
        {nextTile && runnable ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-mist-100 bg-teal-50/40 px-5 py-3.5">
            <p className="text-sm text-mist-700">
              <span className="font-medium text-mist-900">Next: </span>
              {SECTION_COPY[nextTile.slug]?.next ?? nextTile.label}
            </p>
            <Link
              href={`/engagements/${id}/${nextTile.slug}`}
              className={buttonVariants({ size: "sm" })}
            >
              Go to {nextTile.label.toLowerCase()}
              <ArrowRight />
            </Link>
          </div>
        ) : null}
      </Card>

      {canViewAdeetie && pack.stages && pack.stages.length > 0 ? (
        <StageTracker
          engagementId={id}
          stages={pack.stages.map((s) => ({ id: s.id, label: s.label }))}
          current={engagement.stage ?? null}
          canMove={hasCapability(session.role, "engagements.stage")}
          mismatch={stagePhaseMismatch(pack.stages, engagement.stage ?? null, phase)}
          events={stageEvents}
          nextBlockedReason={nextBlockedReason}
        />
      ) : null}

      {canViewAdeetie ? (
        <AdeetiePhasePanel
          position={position}
          savings={savings}
          thresholdPct={pack.sec_config?.minSavingsPct ?? ADEETIE_MIN_SAVINGS_PCT}
          actions={
            nextPhase && canOperateAdeetie ? (
              <AdvancePhaseButton
                engagementId={id}
                nextPhase={nextPhase}
                blockers={blockers}
              />
            ) : null
          }
        />
      ) : null}

      {canViewAdeetie ? (
        <OutcomesPanel
          engagementId={id}
          records={outcomeRecords}
          letters={letters}
          canRecord={canOperateAdeetie}
          missingTable={outcomeBundle?.missingTable ?? false}
        />
      ) : null}

      {canViewAdeetie && outcomeBundle && !outcomeBundle.missingTable ? (
        <SubventionPanel
          summary={summarizeSubvention(
            outcomeBundle.rows as unknown as Parameters<typeof summarizeSubvention>[0]
          )}
        />
      ) : null}

      {canViewAdeetie ? (
        <>
          <MeasuresPanel
            engagementId={id}
            measures={measures}
            savingUnit={savingUnit}
            locked={financeLocked}
          />
          <SavingsPanel
            engagementId={id}
            latest={savingsRun}
            canRun={canOperateAdeetie}
            hasMeasures={measures.length > 0}
          />
          <DprFinanceForm
            engagementId={id}
            loanAmountInr={engagement.loan_amount_inr}
            projectCostInr={engagement.project_cost_inr}
            sanctionedInterestRatePct={engagement.sanctioned_interest_rate_pct}
            sanctioned={sanctionedLoan}
            claimedSubventionPct={engagement.claimed_subvention_pct ?? null}
            locked={financeLocked}
          />
        </>
      ) : null}

      {ecmPayload ? (
        <section className="mb-8">
          <SectionTitle>Energy conservation measure suggestions</SectionTitle>
          <EcmSuggestions payload={ecmPayload} />
        </section>
      ) : null}

      {tiles.length > 0 ? (
        <section>
          <SectionTitle>Sections</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tiles.map((item) => {
              const copy = SECTION_COPY[item.slug];
              const Icon = copy?.icon ?? FileText;
              return (
                <Link
                  key={item.slug}
                  href={`/engagements/${id}/${item.slug}`}
                  className="group flex gap-3 rounded-lg border border-mist-200 bg-white p-4 shadow-xs transition-colors hover:border-teal-300 hover:bg-teal-50/30"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-teal-50 text-teal-700 group-hover:bg-teal-100">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-mist-900">{item.label}</span>
                    {copy ? (
                      <span className="mt-0.5 block text-[13px] leading-snug text-mist-600">
                        {copy.body}
                      </span>
                    ) : null}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {canViewAdeetie && hasCapability(session.role, "reports.download") ? (
        <section className="mt-8">
          <SectionTitle>Reports</SectionTitle>
          <AdeetieReportLinks engagementId={id} />
        </section>
      ) : null}
    </>
  );
}
