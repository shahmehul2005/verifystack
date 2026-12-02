/**
 * Verification planning and risk assessment (DFD 13.0).
 *
 * Before a verifier reads evidence they decide how hard to look. The plan
 * records that decision: a rating per risk factor with the reason, the overall
 * risk that follows, the review sampling rate it implies, whether a site visit
 * is warranted, and the visits planned. Plans are versioned and immutable, and
 * approval is a lead verifier's act.
 *
 * Overall risk is the highest factor rating. That is deliberately conservative
 * and easy to explain to a reviewer: one high-risk factor makes the engagement
 * high-risk, and no average can hide it. The rates below are firm policy
 * defaults, not scheme requirements; whether a scheme prescribes a sampling or
 * site-visit regime is an open item in the regulatory register.
 */

import { z } from "zod";
import { hashCanonical } from "../canonical";

export type RiskRating = "low" | "medium" | "high";

export const RISK_RATINGS: readonly RiskRating[] = ["low", "medium", "high"];

/** Firm policy defaults, overridable by the plan. */
export const POLICY_SAMPLE_RATE: Record<RiskRating, number> = {
  low: 0.1,
  medium: 0.2,
  high: 0.4,
};

export interface RiskFactorDef {
  key: string;
  label: string;
  prompt: string;
  /** A "high" rating on this factor means a site visit is warranted regardless of the overall rating. */
  siteVisitIfHigh?: boolean;
}

/** Manual factors the verifier rates. Automatic ones come from the data (see deriveAutoFactors). */
export const RISK_FACTORS: readonly RiskFactorDef[] = [
  { key: "entity_history", label: "Entity history", prompt: "First verification, or a repeat with a clean record?" },
  { key: "data_source", label: "Data source quality", prompt: "Metered and logged, or manual and estimated?", siteVisitIfHigh: true },
  { key: "process_complexity", label: "Process complexity", prompt: "Single fuel and product, or many streams and by-products?" },
  { key: "boundary_clarity", label: "Boundary clarity", prompt: "Is the installation boundary and its meters clear?", siteVisitIfHigh: true },
  { key: "management_controls", label: "Management controls", prompt: "Are there documented controls over data collection?" },
  { key: "prior_findings", label: "Prior findings", prompt: "Open or repeated findings from earlier periods?" },
];

export const FactorRatingSchema = z.object({
  key: z.string().min(1).max(60),
  rating: z.enum(["low", "medium", "high"]),
  rationale: z.string().trim().min(5).max(1000),
});

export const PlannedVisitSchema = z.object({
  id: z.string().min(1).max(60),
  plannedFor: z.string().max(40),
  location: z.string().trim().min(2).max(200),
  scope: z.string().trim().min(5).max(1000),
  assignedTo: z.string().max(120).optional(),
});

/**
 * One source stream in the risk assessment and the data sampling plan.
 * CCTS 6(6) asks for a risk analysis and 6(8)(v)-(vi) for a data sampling plan and a risk
 * management plan, but sets no method. ISO 14064-3 fills it: risk in three parts, inherent,
 * control and detection (2006 4.4.1), and a risk-based sample drawn per source (A.2.4.6).
 */
export const SourcePlanSchema = z.object({
  /** A pack stream id, or "production" for the output denominator. */
  streamId: z.string().min(1).max(80),
  label: z.string().trim().min(2).max(200),
  expectedSharePct: z.number().min(0).max(100).optional(),
  inherentRisk: z.enum(["low", "medium", "high"]),
  controlRisk: z.enum(["low", "medium", "high"]),
  rationale: z.string().trim().min(5).max(1000),
  population: z.object({
    /** What one record is: "daily DPR entry", "monthly coal invoice". */
    description: z.string().trim().min(3).max(200),
    count: z.number().int().min(1).max(1_000_000),
  }),
  selection: z.enum(["random", "judgemental"]),
  selectionReason: z.string().trim().max(500).optional(),
  sampleSizeOverride: z
    .object({ size: z.number().int().min(1), reason: z.string().trim().min(10).max(500) })
    .optional(),
});
export type SourcePlan = z.infer<typeof SourcePlanSchema>;

/** CCTS 6(8)(ii): activities and schedule. */
export const PlannedActivitySchema = z.object({
  id: z.string().min(1).max(60),
  description: z.string().trim().min(5).max(500),
  streamId: z.string().max(80).optional(),
  assignee: z.string().trim().max(200).optional(),
  plannedFor: z.string().max(40).optional(),
});

/** CCTS 6(8)(viii): interview plan. */
export const PlannedInterviewSchema = z.object({
  id: z.string().min(1).max(60),
  role: z.string().trim().min(2).max(200),
  topic: z.string().trim().min(5).max(500),
  plannedFor: z.string().max(40).optional(),
});

export const PlanContentSchema = z.object({
  factors: z.array(FactorRatingSchema).max(30),
  /** Risk and sampling per source (CCTS 6(6), 6(8)(iv)-(vi); ISO 14064-3 4.4.1, 4.4.3). */
  sources: z.array(SourcePlanSchema).max(60).optional(),
  activities: z.array(PlannedActivitySchema).max(100).optional(),
  interviews: z.array(PlannedInterviewSchema).max(50).optional(),
  /** Control keys from the controls catalogue to test (CCTS 6(8)(vii)). */
  controlsToTest: z.array(z.string().min(1).max(60)).max(40).optional(),
  /** Why this version changes an approved plan (ISO 14064-3:2006 4.4.2, A.2.4.5.2 g). */
  revisionReason: z.string().trim().min(10).max(1000).optional(),
  /** Overrides the policy sampling rate for this engagement, with a reason. */
  sampleRateOverride: z
    .object({ rate: z.number().gt(0).lte(1), reason: z.string().trim().min(10).max(500) })
    .optional(),
  /** Site visit decision. `required` follows the assessment unless the verifier records a reason to waive it. */
  siteVisitWaiverReason: z.string().trim().min(10).max(500).optional(),
  visits: z.array(PlannedVisitSchema).max(50),
  notes: z.string().max(4000).optional(),
});

export type PlanContent = z.infer<typeof PlanContentSchema>;
export type FactorRating = z.infer<typeof FactorRatingSchema>;

export interface AutoFactorInputs {
  /** From declared-vs-extracted: disagreements over compared fields. */
  comparison?: { compared: number; disagree: number } | null;
  /** Control tests whose latest result is a deviation. */
  controlDeviations?: number;
  /** Emission or energy factors in use that are not marked verified. */
  unverifiedFactors?: number;
  /** Share of accepted facts that came from site observation or spreadsheet vs scanned pages is not used. */
  estimatedShare?: number | null;
}

export interface DerivedFactor {
  key: string;
  label: string;
  rating: RiskRating;
  rationale: string;
}

/** Ratings the data supports without anyone's judgement. Shown beside the manual ones. */
export function deriveAutoFactors(input: AutoFactorInputs): DerivedFactor[] {
  const out: DerivedFactor[] = [];
  if (input.comparison && input.comparison.compared > 0) {
    const share = input.comparison.disagree / input.comparison.compared;
    out.push({
      key: "declared_vs_evidence",
      label: "Declared against evidence",
      rating: share === 0 ? "low" : share <= 0.1 ? "medium" : "high",
      rationale: `${input.comparison.disagree} of ${input.comparison.compared} compared values disagree with what the entity declared.`,
    });
  }
  if (typeof input.unverifiedFactors === "number") {
    out.push({
      key: "unverified_factors",
      label: "Unverified factors",
      rating: input.unverifiedFactors === 0 ? "low" : input.unverifiedFactors <= 2 ? "medium" : "high",
      rationale: `${input.unverifiedFactors} emission or energy factor(s) in use are not marked verified.`,
    });
  }
  if (typeof input.controlDeviations === "number" && input.controlDeviations > 0) {
    out.push({
      key: "control_deviations",
      label: "Control deviations",
      rating: input.controlDeviations === 1 ? "medium" : "high",
      rationale: `${input.controlDeviations} tested control(s) did not operate as described. Raise control risk on the sources they cover.`,
    });
  }
  return out;
}

const ORDER: Record<RiskRating, number> = { low: 0, medium: 1, high: 2 };

export function maxRating(ratings: RiskRating[]): RiskRating {
  return ratings.reduce<RiskRating>((m, r) => (ORDER[r] > ORDER[m] ? r : m), "low");
}

export interface PlanAssessment {
  overall: RiskRating;
  /** The factor ratings that drove `overall` (those at the top rating). */
  drivers: string[];
  sampleRate: number;
  sampleRateSource: "policy" | "override";
  siteVisitRecommended: boolean;
  siteVisitReasons: string[];
  /** Site visit recommended, not waived, and no visit planned. */
  siteVisitGap: boolean;
  missingFactors: string[];
}

/**
 * A scheme that requires a site visit in every verification. CCTS does: published Detailed Procedure
 * Section 6(9), "at least one site visit". Only check-verification may skip it, with reasons (7(4)).
 */
export interface SiteVisitMandate {
  citation: string;
}

export const CCTS_SITE_VISIT_MANDATE: SiteVisitMandate = {
  citation:
    "Detailed Procedure for Compliance Mechanism under CCTS (v1.0, July 2024) Section 6(9): the verifier shall conduct at least one site visit",
};

export interface AssessOptions {
  /** When set, a visit is required whatever the risk, and a waiver does not remove it. */
  siteVisitMandate?: SiteVisitMandate;
  /** CCTS Detailed Procedure 6(8): the plan must carry its eight parts before approval. */
  requireCctsPlanContents?: boolean;
}

/** The plan options a scheme imposes. ADEETIE has no sourced visit rule, so none is imposed. */
export function planOptionsForScheme(scheme: string | null | undefined): AssessOptions {
  return scheme === "CCTS" ? { siteVisitMandate: CCTS_SITE_VISIT_MANDATE, requireCctsPlanContents: true } : {};
}

/**
 * Inherent and control risk together set how much detection risk the verifier can accept, and so
 * how many records to test (ISO 14064-3:2006 A.2.4.1: the inverse relationship of the three).
 */
export function combinedRisk(inherent: RiskRating, control: RiskRating): RiskRating {
  const sum = ORDER[inherent] + ORDER[control];
  return sum <= 1 ? "low" : sum === 2 ? "medium" : "high";
}

/** Firm policy, like POLICY_SAMPLE_RATE: never fewer than this many records, unless the population is smaller. */
export const MIN_SOURCE_SAMPLE = 3;

export interface SourceAssessment {
  streamId: string;
  label: string;
  combined: RiskRating;
  sampleSize: number;
  sizeSource: "policy" | "override";
  population: number;
}

export function sampleSizeFor(source: SourcePlan): { size: number; source: "policy" | "override" } {
  const pop = source.population.count;
  if (source.sampleSizeOverride) return { size: Math.min(pop, source.sampleSizeOverride.size), source: "override" };
  const rate = POLICY_SAMPLE_RATE[combinedRisk(source.inherentRisk, source.controlRisk)];
  return { size: Math.min(pop, Math.max(MIN_SOURCE_SAMPLE, Math.ceil(pop * rate))), source: "policy" };
}

export function assessSources(plan: PlanContent): SourceAssessment[] {
  return (plan.sources ?? []).map((s) => {
    const { size, source } = sampleSizeFor(s);
    return {
      streamId: s.streamId,
      label: s.label,
      combined: combinedRisk(s.inherentRisk, s.controlRisk),
      sampleSize: size,
      sizeSource: source,
      population: s.population.count,
    };
  });
}

/** What the plan's approval also depends on, loaded by the caller. */
export interface PlanApprovalContext {
  /** The verification team is recorded and meets the programme's rules. */
  teamComplete?: boolean;
  /** What is missing before planning can rely on the entity's information (CCTS 6(5); ISO 4.4.1). */
  readinessMissing?: string[];
  /** An earlier version was approved, so this one is a revision. */
  priorApproved?: boolean;
  /** Streams with emissions in the latest run. Every one needs a sampling line. */
  runStreams?: { streamId: string; label: string }[];
}

export function assessPlan(plan: PlanContent, auto: DerivedFactor[] = [], opts: AssessOptions = {}): PlanAssessment {
  const rated = [...plan.factors.map((f) => ({ key: f.key, rating: f.rating })), ...auto.map((f) => ({ key: f.key, rating: f.rating }))];
  const overall = maxRating(rated.map((r) => r.rating));
  const drivers = overall === "low" ? [] : rated.filter((r) => r.rating === overall).map((r) => r.key);

  const reasons: string[] = [];
  for (const def of RISK_FACTORS) {
    if (def.siteVisitIfHigh && plan.factors.find((f) => f.key === def.key)?.rating === "high") {
      reasons.push(`${def.label} is rated high.`);
    }
  }
  if (overall === "high") reasons.push("Overall risk is high.");
  if (opts.siteVisitMandate) reasons.unshift(`Required by ${opts.siteVisitMandate.citation}.`);
  const recommended = reasons.length > 0 || overall !== "low";
  if (overall === "medium" && reasons.length === 0) reasons.push("Overall risk is medium.");

  // A scheme mandate cannot be waived by the verifier.
  const waived = Boolean(plan.siteVisitWaiverReason) && !opts.siteVisitMandate;
  const sampleRate = plan.sampleRateOverride?.rate ?? POLICY_SAMPLE_RATE[overall];
  const ratedKeys = new Set(plan.factors.map((f) => f.key));

  return {
    overall,
    drivers,
    sampleRate,
    sampleRateSource: plan.sampleRateOverride ? "override" : "policy",
    siteVisitRecommended: recommended,
    siteVisitReasons: reasons,
    siteVisitGap: recommended && !waived && plan.visits.length === 0,
    missingFactors: RISK_FACTORS.filter((f) => !ratedKeys.has(f.key)).map((f) => f.key),
  };
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanError";
  }
}

/**
 * Approval needs every standard factor rated and a plan for the visit the assessment calls for.
 * Under CCTS it also needs the eight parts of 6(8), the team (6(7)) and the entity's information
 * (6(5)). Any scheme: a revision of an approved plan says why (ISO 14064-3:2006 4.4.2).
 */
export function planApprovalBlockers(
  plan: PlanContent,
  auto: DerivedFactor[] = [],
  opts: AssessOptions = {},
  ctx: PlanApprovalContext = {}
): string[] {
  const a = assessPlan(plan, auto, opts);
  const out: string[] = [];
  if (ctx.priorApproved && !plan.revisionReason) {
    out.push("An earlier version is approved. Say why this one changes it (ISO 14064-3 4.4.2).");
  }
  if (opts.requireCctsPlanContents) {
    if (ctx.teamComplete === false) {
      out.push("Record a verification team that meets the accreditation rules first (Detailed Procedure 6(7); ACVA accreditation 5.4).");
    }
    if (ctx.readinessMissing && ctx.readinessMissing.length > 0) {
      out.push(`The entity's information is not complete enough to plan on (Detailed Procedure 6(5); ISO 14064-3 4.4.1). Missing: ${ctx.readinessMissing.join("; ")}.`);
    }
    const sources = plan.sources ?? [];
    if (sources.length === 0) {
      out.push("Add the source streams with their inherent and control risk and the records to sample (Detailed Procedure 6(6), 6(8)(iv)-(vi)).");
    }
    for (const s of sources) {
      if (s.selection === "judgemental" && !(s.selectionReason && s.selectionReason.length >= 10)) {
        out.push(`${s.label}: a judgemental selection needs its reason.`);
      }
    }
    const covered = new Set(sources.map((s) => s.streamId));
    const uncovered = (ctx.runStreams ?? []).filter((s) => !covered.has(s.streamId));
    if (uncovered.length > 0) {
      out.push(`Every source with emissions needs a sampling line. Not covered: ${uncovered.map((s) => s.label).join(", ")}.`);
    }
    if (!plan.activities?.length) out.push("List the verification activities and their schedule (Detailed Procedure 6(8)(ii)).");
    if (!plan.controlsToTest?.length) out.push("Choose the data controls to test (Detailed Procedure 6(8)(vii)).");
    if (!plan.interviews?.length) out.push("Plan the interviews: who, and on what (Detailed Procedure 6(8)(viii)).");
  }
  if (a.missingFactors.length > 0) {
    const labels = a.missingFactors.map((k) => RISK_FACTORS.find((f) => f.key === k)?.label ?? k);
    out.push(`Rate every risk factor first. Missing: ${labels.join(", ")}.`);
  }
  if (a.siteVisitGap && opts.siteVisitMandate) {
    out.push(`A site visit is required (${opts.siteVisitMandate.citation}). Plan at least one visit; it cannot be waived.`);
  } else if (a.siteVisitGap) {
    out.push(
      `A site visit is recommended (${a.siteVisitReasons.join(" ")}). Plan a visit or record why it is not needed.`
    );
  }
  return out;
}

export function planContentHash(plan: PlanContent): string {
  return hashCanonical(plan);
}
