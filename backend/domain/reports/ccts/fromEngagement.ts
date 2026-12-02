/**
 * Build the CCTS verification report model from an engagement's records.
 *
 * Layout follows the published Detailed Procedure 6(16) (and Form B, Annexure VII); where 6(16)
 * is silent, ISO 14064-3:2006 A.2.9.1.1 fills the statement's contents: the responsibilities of
 * each side, a description of the work, the level of assurance, a qualification paragraph between
 * scope and opinion (A.2.9.2.4). Every number comes from a record or a figure computed elsewhere
 * in code; this module only arranges them. Missing records are shown as missing, never filled in.
 */
import type { CalcResult } from "../../calc/engine";
import type { EngagementTerms } from "../../engagements/terms";
import type { TeamContent } from "../../team/team";
import { TEAM_ROLE_LABEL } from "../../team/teamOptions";
import type { PlanContent, SourceAssessment } from "../../planning/plan";
import type { SamplingEvaluation } from "../../sampling/projection";
import type { MaterialityAssessment } from "../../materiality/assess";
import type { ClassifiedFinding } from "../../findings/classify";
import type { StatementHistory } from "../../statement/reported";
import { STATEMENT_KEY_LABEL } from "../../statement/reported";
import { CONTROL_CATALOGUE, CONTROL_RESULT_LABEL, type ControlResult } from "../../controls/controlsOptions";
import { COMMUNICATION_LABEL, type CommunicationKind } from "../../communications/communicationsOptions";
import { OPINION_LABEL, type OpinionType } from "../../opinion/opinionOptions";
import type { CctsReportFinding, CctsReportModel, CctsReportSection } from "./model";

export interface CctsReportInput {
  engagement: { clientName: string; plantName: string | null; complianceYear: string; packId: string; packVersion: string; sector: string };
  agencyName: string;
  preparedOn: string;
  terms: EngagementTerms | null;
  team: TeamContent | null;
  plan: { version: number; content: PlanContent; sources: SourceAssessment[] } | null;
  sampling: SamplingEvaluation;
  controls: { key: string; result: ControlResult; note: string }[];
  communications: { kind: CommunicationKind; occurredOn: string; attendees: string; summary: string }[];
  statement: StatementHistory;
  statementSource: string | null;
  assessment: MaterialityAssessment;
  findings: (ClassifiedFinding & { clause: string; detail: string })[];
  opinion: { type: OpinionType; reasons: string; conclusion: string; version: number; current: boolean } | null;
  run: {
    engineVersion: string;
    packId: string;
    packVersion: string;
    factorSetVersion: string;
    inputHash: string;
    chainHash: string | null;
    result: CalcResult;
  } | null;
  signoffs: { role: string; name: string; at: string }[];
}

const fmt = (n: number | null | undefined, dp = 1) =>
  n === null || n === undefined ? "not recorded" : n.toLocaleString("en-IN", { maximumFractionDigits: dp });

const FINDING_STATUS = (f: ClassifiedFinding): CctsReportFinding["status"] =>
  f.open ? "open" : f.state === "closed" || f.corrected ? "resolved" : "accepted_with_explanation";

export function buildCctsReportModel(i: CctsReportInput): CctsReportModel {
  const party = i.terms?.responsibleParty ?? [i.engagement.clientName, i.engagement.plantName].filter(Boolean).join(", ");
  const a = i.assessment;
  const totalBucket = a.buckets.find((b) => b.bucket === "total") ?? null;
  const signed = i.signoffs.length >= 2;
  const sections: CctsReportSection[] = [];

  sections.push({
    heading: "1. Responsibilities",
    paragraphs: [
      `${party} is responsible for its GHG emissions report and the information that supports it, prepared under the Detailed Procedure for Compliance Mechanism under CCTS.`,
      `${i.agencyName}, the verification agency, is responsible for expressing an opinion on that report based on the verification described below. The agency did not take part in preparing the report or the monitoring plan (ACVA accreditation 5.5.9).`,
    ],
  });

  sections.push({
    heading: "2. Objectives, criteria, scope and level of assurance",
    paragraphs: i.terms
      ? [
          i.terms.objectives,
          `Level of assurance: ${i.terms.levelOfAssurance}. Materiality: ${i.terms.materiality.quantitativePct}% of total reported emissions${i.terms.materiality.basis === "per_category" ? ", and of direct and indirect emissions each" : ""}. ${i.terms.materiality.qualitative}`,
          `Boundary: ${i.terms.scope.boundary} Period: ${i.terms.scope.periodStart} to ${i.terms.scope.periodEnd}. Gases: ${i.terms.scope.ghgs.join(", ")}.${i.terms.scope.exclusions ? ` Exclusions: ${i.terms.scope.exclusions}` : ""}`,
        ]
      : ["Engagement terms are not recorded."],
    bullets: i.terms?.criteria.map((c) => `${c.title}${c.version ? `, ${c.version}` : ""}`),
  });

  sections.push({
    heading: "3. Verification team",
    tables: i.team
      ? [
          {
            columns: ["Name", "Role", "Credentials"],
            widths: [3, 3, 6],
            rows: i.team.members.map((m) => ({
              cells: [
                m.name,
                `${TEAM_ROLE_LABEL[m.role]}${m.alsoSectorExpert ? ", sector expert" : ""}${m.external ? ", external" : ""}`,
                m.credentials.map((c) => `${c.kind.replace(/_/g, " ")}: ${c.reference}${c.validUntil ? ` (to ${c.validUntil})` : ""}${c.years ? `, ${c.years} y` : ""}`).join("; ") || "none recorded",
              ],
            })),
          },
        ]
      : undefined,
    paragraphs: i.team ? undefined : ["The verification team is not recorded."],
  });

  const planParas: string[] = [];
  if (!i.plan) planParas.push("No verification plan is approved.");
  sections.push({
    heading: "4. Verification plan, risk assessment and data sampling",
    paragraphs: i.plan
      ? [`Plan version ${i.plan.version}. Risk is assessed per source as inherent and control risk; the records to test follow from both (Detailed Procedure 6(6), 6(8); ISO 14064-3 4.4.1, 4.4.3).`]
      : planParas,
    tables: i.plan
      ? [
          {
            title: "Data sampling plan and results",
            columns: ["Source", "Inherent / control", "Population", "Planned", "Tested", "Differ", "Projected"],
            widths: [4, 3, 2, 2, 2, 2, 3],
            rows: i.plan.content.sources?.map((s) => {
              const ev = i.sampling.sources.find((x) => x.streamId === s.streamId);
              const plan = i.plan!.sources.find((x) => x.streamId === s.streamId);
              return {
                cells: [
                  s.label,
                  `${s.inherentRisk} / ${s.controlRisk}`,
                  `${s.population.count} ${s.population.description}`,
                  String(plan?.sampleSize ?? "—"),
                  String(ev?.tested ?? 0),
                  String(ev?.differing ?? 0),
                  ev?.projected === null || ev?.projected === undefined ? "—" : `${fmt(ev.projected, 3)} ${ev.category === "output" ? "t" : "tCO2e"}`,
                ],
              };
            }) ?? [],
          },
        ]
      : undefined,
    bullets: i.sampling.insufficientEvidence.length ? i.sampling.insufficientEvidence : undefined,
  });

  const tested = i.controls;
  sections.push({
    heading: "5. Data controls",
    paragraphs: tested.length ? undefined : ["No control tests are recorded."],
    tables: tested.length
      ? [
          {
            columns: ["Control", "Result", "Note"],
            widths: [4, 3, 6],
            rows: tested.map((c) => ({
              cells: [CONTROL_CATALOGUE.find((d) => d.key === c.key)?.label ?? c.key, CONTROL_RESULT_LABEL[c.result], c.note || "—"],
            })),
          },
        ]
      : undefined,
  });

  const st = i.statement;
  sections.push({
    heading: "6. The reported statement and the recalculation",
    paragraphs: [
      st.latest
        ? `Statement version ${st.latest.version}${i.statementSource ? `, from ${i.statementSource}` : ", with no source document recorded"}.`
        : "The entity's reported statement is not recorded as a version.",
    ],
    tables: [
      {
        columns: ["Line", "Reported", "Recalculated", "Difference", "% of reported"],
        widths: [4, 3, 3, 3, 2],
        rows: a.comparisons.map((c) => ({
          cells: [
            c.category === "output" ? "Equivalent output (t)" : `${c.category} (tCO2e)`,
            fmt(c.reported),
            fmt(c.recalculated),
            fmt(c.difference),
            c.pct === null ? "—" : `${c.pct.toFixed(2)}%`,
          ],
        })),
      },
      ...(st.changes.length
        ? [
            {
              title: "Changes from the initial submission (Detailed Procedure 6(14)(ii))",
              columns: ["Line", "Initial", "Latest", "Change"],
              widths: [4, 3, 3, 3],
              rows: st.changes.map((c) => ({ cells: [STATEMENT_KEY_LABEL[c.key], fmt(c.initial), fmt(c.latest), fmt(c.difference)] })),
            },
          ]
        : []),
    ],
  });

  sections.push({
    heading: "7. Record of interactions",
    paragraphs: i.communications.length ? undefined : ["No interactions are recorded."],
    tables: i.communications.length
      ? [
          {
            columns: ["Date", "Kind", "Attendees", "Summary"],
            widths: [2, 3, 3, 6],
            rows: i.communications.map((c) => ({ cells: [c.occurredOn, COMMUNICATION_LABEL[c.kind], c.attendees || "—", c.summary] })),
          },
        ]
      : undefined,
  });

  const qualification =
    i.opinion && i.opinion.type !== "unmodified"
      ? {
          heading: "8. Basis for the qualified opinion",
          paragraphs: [i.opinion.reasons || "Reasons are not recorded."],
        }
      : null;
  if (qualification) sections.push(qualification);

  const findings: CctsReportFinding[] = i.findings
    .filter((f) => f.kind !== "observation" || f.open)
    .map((f) => ({
      id: f.id,
      kind: f.kind,
      title: f.title,
      detail: f.detail,
      clause: f.clause,
      magnitudeT: f.magnitudeT ?? undefined,
      magnitudeBasis: f.magnitudeT === null ? undefined : f.signed ? "Reported minus the verifier's best estimate." : "Size as raised, unsigned.",
      requiredResponse: f.open ? "Open: the entity is to respond with evidence." : "Closed.",
      status: FINDING_STATUS(f),
    }));

  const opinionHeading = i.opinion ? `Opinion: ${OPINION_LABEL[i.opinion.type]}${i.opinion.current ? "" : " (out of date: the record changed after it was formed)"}` : "No opinion is recorded";

  return {
    banner: signed ? `Signed by ${i.signoffs.map((s) => s.name).join(" and ")}` : "DRAFT - not signed. Generated from the engagement record.",
    title: "Verification report",
    subtitle: `CCTS compliance mechanism, ${i.engagement.complianceYear}`,
    entity: {
      name: party,
      address: "",
      registrationNo: "",
      sector: i.engagement.sector,
      subSector: "",
    },
    verifier: { name: i.agencyName, registration: "" },
    period: i.terms ? `${i.terms.scope.periodStart} to ${i.terms.scope.periodEnd}` : i.engagement.complianceYear,
    preparedOn: i.preparedOn,
    summary: [
      { label: "Reported total emissions", value: `${fmt(st.latest?.parsed.total ?? a.comparisons.find((c) => c.category === "total")?.reported)} tCO2e`, source: st.latest ? `Statement v${st.latest.version}` : "Declared values" },
      { label: "Recalculated total emissions", value: `${fmt(i.run ? i.run.result.totalEmissions.value / 1000 : null)} tCO2e`, source: i.run ? `Run ${i.run.inputHash.slice(0, 12)}` : "No run" },
      { label: "Recalculated GEI", value: i.run ? String(i.run.result.gei) : "not recorded", source: i.run ? `Engine ${i.run.engineVersion}` : "No run" },
      { label: "Opinion", value: i.opinion ? OPINION_LABEL[i.opinion.type] : "none", source: i.opinion ? `Opinion v${i.opinion.version}` : "—" },
    ],
    opinion: { heading: opinionHeading, text: i.opinion?.conclusion ?? "The lead verifier has not formed an opinion." },
    sections,
    findings,
    materiality: {
      totalReportedT: totalBucket?.base ?? 0,
      thresholdPct: a.pct ?? 0,
      thresholdT: totalBucket?.threshold ?? 0,
      quantifiedT: totalBucket?.misstatements ?? 0,
      exceeded: a.quantitativeExceeded,
      note: [
        ...a.buckets.map(
          (b) => `${b.bucket}: threshold ${fmt(b.threshold)} tCO2e, misstatements ${fmt(b.misstatements)}, recalculation difference ${fmt(b.recalculationDifference)}${b.exceeded ? ", exceeded" : ""}.`
        ),
        ...a.qualitative,
      ].join(" "),
    },
    formB: {
      items: [
        { letter: "a", text: "Data collection for the E2 form verified", status: i.plan ? "See sections 4-6" : "Not evidenced" },
        { letter: "b", text: "GHG emission reduction measures in Form A verified", status: "To be confirmed by the signatory" },
        { letter: "c", text: "Compliance with the norms", status: a.ready ? "See materiality" : "Not concluded" },
        { letter: "d", text: "GHG emissions report verified", status: st.latest ? `Statement v${st.latest.version}` : "Not recorded" },
        { letter: "e", text: "Carbon credit certificate entitlement", status: "Computed by BEE from the verified GEI" },
        { letter: "f", text: "Due professional care exercised", status: signed ? "Attested at sign-off" : "Not signed" },
      ],
      signatory: i.signoffs.find((s) => s.role === "lead_verifier")?.name ?? "Not signed",
    },
    run: i.run
      ? [
          {
            title: "Verifier's recalculation",
            engineVersion: i.run.engineVersion,
            packId: i.run.packId,
            packVersion: i.run.packVersion,
            factorSetVersion: i.run.factorSetVersion,
            inputHash: i.run.inputHash,
            chainHash: i.run.chainHash ?? "—",
            result: i.run.result,
          },
        ]
      : [],
    sources: [
      "Detailed Procedure for Compliance Mechanism under CCTS, v1.0, July 2024",
      "ACVA accreditation procedure, v1.0, July 2024",
      "ISO 14064-3, applied where the CCTS procedure is silent (ADR 0029)",
    ],
  };
}
