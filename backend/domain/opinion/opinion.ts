/**
 * Verification opinion (ISO 14064-3:2019 6.3.2 and clause 9; CCTS Detailed Procedure 6(16)).
 *
 *   unmodified  the statement is free of material misstatement and conforms to the criteria
 *   modified    a material matter that is not pervasive, or a scope limitation in part
 *   adverse     a material and pervasive misstatement
 *   disclaimer  sufficient evidence could not be obtained and the possible effects are material
 *               and pervasive
 *
 * Code works out which types the record allows and suggests one. Whether a matter is pervasive is a
 * judgement, so between modified, adverse and disclaimer the lead verifier chooses and writes the
 * reasons. Code refuses only what the record contradicts: an unmodified opinion while a threshold
 * is exceeded or a scope limitation is open, an adverse opinion with no misstatement or
 * non-conformity, a disclaimer with nothing missing.
 *
 * The opinion is bound to a hash of the assessment it was formed on. If facts, runs, findings or the
 * statement change afterwards, the opinion is stale and sign-off waits for a new one.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import type { MaterialityAssessment } from "../materiality/assess";

import { MIN_REASONS_CHARS, OPINION_LABEL, OPINION_TYPES, type OpinionType } from "./opinionOptions";
export * from "./opinionOptions";

export const OpinionSchema = z.object({
  type: z.enum(OPINION_TYPES),
  /** Required for every type but unmodified. */
  reasons: z.string().trim().max(5000).default(""),
  conclusion: z.string().trim().min(30).max(5000),
});
export type OpinionInput = z.infer<typeof OpinionSchema>;

export interface OpinionOption {
  type: OpinionType;
  allowed: boolean;
  /** Why it is not allowed, when it is not. */
  reason: string | null;
}

export interface OpinionGuidance {
  options: OpinionOption[];
  suggested: OpinionType;
  why: string[];
}

export function opinionGuidance(a: MaterialityAssessment): OpinionGuidance {
  const blocksUnmodified: string[] = [];
  if (!a.ready) blocksUnmodified.push(...a.missing);
  // ISO 14064-3 6.3.1 sufficiency of evidence; CCTS 6(16): a positive opinion only when free of material misstatement.
  if (a.insufficientEvidence.length) blocksUnmodified.push("Planned tests are not complete, so the evidence is not yet sufficient.");
  if (a.quantitativeExceeded) blocksUnmodified.push("A materiality threshold is exceeded.");
  if (a.openScopeLimitations.length) blocksUnmodified.push("Scope limitations are open.");
  if (a.unquantifiedMisstatements.length) blocksUnmodified.push("Open misstatements have no size, so materiality cannot be concluded.");
  const blockingNc = a.openNonConformities.filter((f) => f.severity === "block");
  if (blockingNc.length) blocksUnmodified.push("Blocking non-conformities are open.");

  const hasMisstatementOrNc =
    a.quantitativeExceeded || a.openMisstatements.length > 0 || a.openNonConformities.length > 0;
  const hasLimitation = a.openScopeLimitations.length > 0 || !a.ready || a.insufficientEvidence.length > 0;

  const options: OpinionOption[] = [
    {
      type: "unmodified",
      allowed: blocksUnmodified.length === 0,
      reason: blocksUnmodified.length ? blocksUnmodified.join(" ") : null,
    },
    { type: "modified", allowed: true, reason: null },
    {
      type: "adverse",
      allowed: hasMisstatementOrNc,
      reason: hasMisstatementOrNc ? null : "No misstatement or non-conformity is recorded to base an adverse opinion on.",
    },
    {
      type: "disclaimer",
      allowed: hasLimitation,
      reason: hasLimitation ? null : "Nothing is recorded as missing, so there is no ground to disclaim.",
    },
  ];

  const why: string[] = [];
  let suggested: OpinionType;
  if (!a.ready) {
    suggested = "disclaimer";
    why.push(...a.missing);
  } else if (blocksUnmodified.length === 0) {
    suggested = "unmodified";
    why.push("No threshold is exceeded and nothing that would limit the opinion is open.");
  } else {
    suggested = "modified";
    why.push(...blocksUnmodified);
    if (a.quantitativeExceeded) why.push("If the misstatement is pervasive, the opinion is adverse.");
    if (a.openScopeLimitations.length) why.push("If the missing evidence is pervasive, disclaim the opinion.");
  }
  return { options, suggested, why };
}

export class OpinionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpinionError";
  }
}

export function assertOpinionAllowed(input: OpinionInput, guidance: OpinionGuidance): void {
  const opt = guidance.options.find((o) => o.type === input.type);
  if (!opt?.allowed) throw new OpinionError(`${OPINION_LABEL[input.type]} is not open on this record. ${opt?.reason ?? ""}`.trim());
  if (input.type !== "unmodified" && input.reasons.length < MIN_REASONS_CHARS) {
    throw new OpinionError(`State the reasons for a ${input.type} opinion (at least ${MIN_REASONS_CHARS} characters; ISO 14064-3 clause 9).`);
  }
}

/** A stable fingerprint of what the opinion was formed on. Finding order and float noise do not change it. */
export function assessmentHash(a: MaterialityAssessment, extra: { runInputHash: string | null; termsHash: string | null }): string {
  const round = (n: number | null) => (n === null ? null : Math.round(n * 1000) / 1000);
  const finding = (f: { id: string; kind: string; magnitudeT: number | null; category: string; open: boolean }) => [
    f.id,
    f.kind,
    f.category,
    round(f.magnitudeT),
    f.open,
  ];
  const all = [...a.openMisstatements, ...a.openNonConformities, ...a.openScopeLimitations]
    .map(finding)
    .sort((x, y) => String(x[0]).localeCompare(String(y[0])));
  const body = {
    run: extra.runInputHash,
    terms: extra.termsHash,
    comparisons: a.comparisons.map((c) => [c.category, round(c.reported), round(c.recalculated)]),
    buckets: a.buckets.map((b) => [b.bucket, round(b.threshold), round(b.misstatements), b.exceeded]),
    findings: all,
    // Added with ADR 0029. Left out when empty so an assessment without sampling keeps its earlier hash.
    ...(a.projectedMisstatements.length
      ? { projected: a.projectedMisstatements.map((p) => [p.streamId, p.category, round(p.magnitudeT)]).sort() }
      : {}),
    ...(a.insufficientEvidence.length ? { insufficient: [...a.insufficientEvidence].sort() } : {}),
    ...(a.controlDeviations.length ? { deviations: [...a.controlDeviations].sort() } : {}),
  };
  return createHash("sha256").update(JSON.stringify(body)).digest("hex");
}

export function opinionContentHash(input: OpinionInput, assessment: string): string {
  return createHash("sha256").update(JSON.stringify([input.type, input.reasons, input.conclusion, assessment])).digest("hex");
}

/** Deterministic draft wording, from the terms. The verifier edits it; no model writes it. */
export function draftConclusion(args: {
  type: OpinionType;
  responsibleParty: string;
  period: string;
  criteria: string[];
  levelOfAssurance: "reasonable" | "limited";
}): string {
  const crit = args.criteria.join("; ");
  const subject = `the GHG statement of ${args.responsibleParty} for ${args.period}`;
  if (args.levelOfAssurance === "limited") {
    return args.type === "unmodified"
      ? `Based on the procedures performed, which are less extensive than for reasonable assurance, nothing has come to our attention that causes us to believe that ${subject} is not prepared, in all material respects, in accordance with ${crit}.`
      : `Because of the matters described in the basis for this opinion, we are unable to conclude on ${subject} against ${crit}.`;
  }
  switch (args.type) {
    case "unmodified":
      return `In our opinion, ${subject} is free of material misstatement and is prepared, in all material respects, in accordance with ${crit}.`;
    case "modified":
      return `In our opinion, except for the effects of the matters described in the basis for this opinion, ${subject} is prepared, in all material respects, in accordance with ${crit}.`;
    case "adverse":
      return `In our opinion, because of the significance of the matters described in the basis for this opinion, ${subject} is materially misstated and is not prepared in accordance with ${crit}.`;
    case "disclaimer":
      return `Because of the significance of the matters described in the basis for this opinion, we have not been able to obtain sufficient appropriate evidence to form an opinion on ${subject}, and we do not express one.`;
  }
}

export type OpinionStatus = "not_required" | "missing" | "stale" | "invalid" | "current";

export interface OpinionState {
  status: OpinionStatus;
  blocks: boolean;
  message: string | null;
}

export function opinionRequired(scheme: string | null | undefined): boolean {
  return scheme === "CCTS";
}

export function evaluateOpinionState(args: {
  required: boolean;
  latest: { opinion_type: OpinionType; assessment_hash: string } | null;
  currentAssessmentHash: string;
  guidance: OpinionGuidance;
}): OpinionState {
  if (!args.latest) {
    return args.required
      ? { status: "missing", blocks: true, message: "No verification opinion is recorded. Form the opinion before sign-off (ISO 14064-3 clause 9)." }
      : { status: "not_required", blocks: false, message: null };
  }
  if (args.latest.assessment_hash !== args.currentAssessmentHash) {
    return {
      status: "stale",
      blocks: args.required,
      message: "The facts, run, findings or statement changed after the opinion was recorded. Record the opinion again.",
    };
  }
  const opt = args.guidance.options.find((o) => o.type === args.latest!.opinion_type);
  if (!opt?.allowed) {
    return { status: "invalid", blocks: args.required, message: `The recorded opinion is no longer open on this record. ${opt?.reason ?? ""}`.trim() };
  }
  return { status: "current", blocks: false, message: null };
}

export function assertOpinionAllowsSignoff(state: OpinionState): void {
  if (state.blocks && state.message) throw new OpinionError(state.message);
}
