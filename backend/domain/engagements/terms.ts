/**
 * Engagement terms (ISO 14064-3:2019 clause 5.1, pre-engagement).
 *
 * Before planning, the verifier and the client agree what the engagement is: its type, the level of
 * assurance, the objectives, the criteria, the scope (boundary, GHGs, period) and the materiality,
 * and who the responsible party and the intended users are. Each recorded set is a new immutable
 * version, like the plan and the acceptance declaration.
 *
 * A programme may fix some of these. CCTS does: verification at a reasonable level of assurance
 * (Detailed Procedure 6(3)) with materiality at 2% of total reported emissions (6(12)). Those are
 * enforced here as blockers, so a CCTS engagement cannot record a looser term.
 */
import { createHash } from "node:crypto";
import { z } from "zod";

import {
  ASSURANCE_LEVELS,
  ENGAGEMENT_TYPES,
  ENGAGEMENT_TYPE_LABEL,
  GHG_GASES,
  MATERIALITY_BASES,
  type AssuranceLevel,
  type EngagementType,
} from "./termsOptions";
export * from "./termsOptions";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");

export const EngagementTermsSchema = z.object({
  engagementType: z.enum(ENGAGEMENT_TYPES),
  levelOfAssurance: z.enum(ASSURANCE_LEVELS),
  objectives: z.string().trim().min(20).max(2000),
  criteria: z
    .array(z.object({ title: z.string().trim().min(3).max(300), version: z.string().trim().max(100) }))
    .min(1)
    .max(20),
  scope: z.object({
    boundary: z.string().trim().min(10).max(2000),
    ghgs: z.array(z.enum(GHG_GASES)).min(1),
    periodStart: isoDate,
    periodEnd: isoDate,
    exclusions: z.string().trim().max(2000).optional(),
  }),
  materiality: z.object({
    /** Percentage of the base the threshold is set on. */
    quantitativePct: z.number().gt(0).lte(10),
    basis: z.enum(MATERIALITY_BASES),
    /** Qualitative considerations: what would be material whatever its size. */
    qualitative: z.string().trim().min(10).max(2000),
  }),
  responsibleParty: z.string().trim().min(2).max(300),
  intendedUsers: z.array(z.string().trim().min(2).max(200)).min(1).max(10),
});
export type EngagementTerms = z.infer<typeof EngagementTermsSchema>;

/** What a programme fixes. Absent fields are the verifier's to agree with the client. */
export interface SchemeTermRules {
  engagementType?: EngagementType;
  levelOfAssurance?: AssuranceLevel;
  maxMaterialityPct?: number;
  requiredGhgs?: (typeof GHG_GASES)[number][];
  citation: string;
}

export const CCTS_TERM_RULES: SchemeTermRules = {
  engagementType: "verification",
  levelOfAssurance: "reasonable",
  maxMaterialityPct: 2,
  // Published Detailed Procedure 4.2(1): CO2 and PFCs.
  requiredGhgs: ["CO2"],
  citation:
    "Detailed Procedure for Compliance Mechanism under CCTS (v1.0, July 2024): 6(3) reasonable assurance, 6(12) materiality 2% of total reported emissions, 4.2(1) CO2 and PFCs",
};

export function termRulesForScheme(scheme: string | null | undefined): SchemeTermRules | null {
  return scheme === "CCTS" ? CCTS_TERM_RULES : null;
}

/** Terms are a sign-off gate for CCTS. Other schemes may record them; nothing waits on them. */
export function termsRequired(scheme: string | null | undefined): boolean {
  return scheme === "CCTS";
}

/** Financial-year label "FY2025-26" to its first and last day. Unknown labels return null. */
export function periodOfComplianceYear(label: string | null | undefined): { start: string; end: string } | null {
  const m = /(\d{4})\s*[-\u2013/]\s*(\d{2,4})/.exec(label ?? "");
  if (!m) return null;
  const start = Number(m[1]);
  return { start: `${start}-04-01`, end: `${start + 1}-03-31` };
}

/** A starting point for the form. Every field is still the verifier's to confirm. */
export function defaultTerms(engagement: {
  scheme: string | null;
  client_name: string;
  plant_name?: string | null;
  compliance_year: string;
}): EngagementTerms {
  const period = periodOfComplianceYear(engagement.compliance_year) ?? { start: "", end: "" };
  const ccts = engagement.scheme === "CCTS";
  const party = engagement.plant_name ? `${engagement.client_name}, ${engagement.plant_name}` : engagement.client_name;
  return {
    engagementType: "verification",
    levelOfAssurance: "reasonable",
    objectives: ccts
      ? `Express an opinion, with reasonable assurance, on whether ${party}'s GHG emissions report and GHG emission intensity for ${engagement.compliance_year} are free of material misstatement and conform to the criteria.`
      : `Express an opinion on whether ${party}'s statement for ${engagement.compliance_year} is free of material misstatement and conforms to the criteria.`,
    criteria: ccts
      ? [
          { title: "Detailed Procedure for Compliance Mechanism under CCTS", version: "v1.0, July 2024" },
          { title: "Greenhouse Gases Emission Intensity Target Rules", version: "2025" },
          { title: "ISO 14064-3", version: "2019" },
        ]
      : [{ title: "ISO 14064-3", version: "2019" }],
    scope: {
      boundary: "Gate-to-gate boundary of the plant as described in the BEE-reviewed monitoring plan.",
      ghgs: ccts ? ["CO2", "PFCs"] : ["CO2"],
      periodStart: period.start,
      periodEnd: period.end,
      exclusions: ccts
        ? "Biogenic emissions (reported separately), renewable energy, co-processed alternative fuel under CPCB/SPCB rules, colony, construction and outside transport, refrigerant leakage, exported energy (Detailed Procedure 4.4(3))."
        : "",
    },
    materiality: {
      quantitativePct: ccts ? 2 : 5,
      basis: "per_category",
      qualitative:
        "Systematic omission of a source stream or gas, control failures that erode confidence in the data, records that cannot be located, and non-conformity with the monitoring plan.",
    },
    responsibleParty: party,
    intendedUsers: ccts ? ["Bureau of Energy Efficiency", "State Designated Agency", party] : [party],
  };
}

export interface TermsBlocker {
  code: string;
  message: string;
}

export interface TermsOutcome {
  outcome: "complete" | "blocked";
  blockers: TermsBlocker[];
}

/** The terms against the programme's rules and their own consistency. Nothing is corrected silently. */
export function evaluateTerms(terms: EngagementTerms, scheme: string | null | undefined): TermsOutcome {
  const blockers: TermsBlocker[] = [];
  const rules = termRulesForScheme(scheme);
  if (terms.scope.periodEnd < terms.scope.periodStart) {
    blockers.push({ code: "period_order", message: "The period ends before it starts." });
  }
  if (rules?.engagementType && terms.engagementType !== rules.engagementType) {
    blockers.push({
      code: "engagement_type",
      message: `This programme requires a ${ENGAGEMENT_TYPE_LABEL[rules.engagementType].toLowerCase()} engagement (${rules.citation}).`,
    });
  }
  if (rules?.levelOfAssurance && terms.levelOfAssurance !== rules.levelOfAssurance) {
    blockers.push({
      code: "level_of_assurance",
      message: `This programme requires a ${rules.levelOfAssurance} level of assurance (${rules.citation}).`,
    });
  }
  if (rules?.maxMaterialityPct !== undefined && terms.materiality.quantitativePct > rules.maxMaterialityPct) {
    blockers.push({
      code: "materiality",
      message: `Materiality cannot be looser than ${rules.maxMaterialityPct}% under this programme (${rules.citation}).`,
    });
  }
  for (const gas of rules?.requiredGhgs ?? []) {
    if (!terms.scope.ghgs.includes(gas)) {
      blockers.push({ code: "ghgs", message: `${gas} must be in scope under this programme (${rules!.citation}).` });
    }
  }
  return { outcome: blockers.length === 0 ? "complete" : "blocked", blockers };
}

export function termsContentHash(terms: EngagementTerms): string {
  return createHash("sha256").update(JSON.stringify(canonical(terms))).digest("hex");
}

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, canonical((v as Record<string, unknown>)[k])])
    );
  }
  return v;
}

export type TermsStatus = "not_required" | "missing" | "blocked" | "complete";

export interface TermsState {
  status: TermsStatus;
  blocks: boolean;
  message: string | null;
}

export class TermsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TermsError";
  }
}

export function evaluateTermsState(args: {
  required: boolean;
  latest: { outcome: "complete" | "blocked" } | null;
}): TermsState {
  if (!args.latest) {
    return args.required
      ? {
          status: "missing",
          blocks: true,
          message:
            "No engagement terms are recorded. Agree the level of assurance, objectives, criteria, scope and materiality before sign-off (Plan page; ISO 14064-3 clause 5.1).",
        }
      : { status: "not_required", blocks: false, message: null };
  }
  if (args.latest.outcome === "blocked") {
    return {
      status: "blocked",
      blocks: args.required,
      message: "The latest engagement terms break a programme rule. Record corrected terms.",
    };
  }
  return { status: "complete", blocks: false, message: null };
}

export function assertTermsAllowSignoff(state: TermsState): void {
  if (state.blocks && state.message) throw new TermsError(state.message);
}
