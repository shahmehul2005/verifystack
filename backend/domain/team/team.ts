/**
 * The verification team of one engagement.
 *
 * Precedence (ADR 0029): where the CCTS rules say something, they govern; where they are silent,
 * ISO 14064-3 does.
 *
 * - CCTS (ACVA accreditation procedure v1.0, July 2024): a team of at least four (5.4.6); a lead
 *   verifier who is a BEE Accredited Energy Auditor and holds an ISO 14064 lead verifier
 *   certificate, verifiers who are BEE Certified Energy Auditors with the same certificate
 *   (Table 3); a sector expert with at least ten years in the sector, who may be a team member
 *   (Table 3, 5.4.6); an independent reviewer off the team with the lead's qualifications
 *   (4.3.3, 4.4.3-4.4.4, 5.4.3); a written agreement with every external expert (5.4.2). The
 *   independent technical review is by a lead verifier not on the team (Detailed Procedure 6(15)).
 * - ISO 14064-3:2006 A.2.2 fills the rest: one team leader, experts directed by the leader, and a
 *   reviewer appointed when the leader is (A.2.2.5). For a scheme without CCTS rules the team is
 *   optional and only that much is checked.
 *
 * Code checks what is recorded. Whether a certificate is genuine is the verifier's evidence, kept
 * as a reference on each credential.
 */
import { z } from "zod";
import { hashCanonical } from "../canonical";
import { CREDENTIAL_KINDS, TEAM_ROLES, TEAM_ROLE_LABEL, type CredentialKind, type TeamRole } from "./teamOptions";
export * from "./teamOptions";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");

export const CredentialSchema = z.object({
  kind: z.enum(CREDENTIAL_KINDS),
  /** Certificate or registration number, or a short description for experience. */
  reference: z.string().trim().min(2).max(200),
  validUntil: isoDate.optional(),
  /** Years, for sector experience. */
  years: z.number().min(0).max(60).optional(),
});
export type Credential = z.infer<typeof CredentialSchema>;

export const TeamMemberSchema = z.object({
  id: z.string().min(1).max(60),
  /** A firm member's user id. Required for the lead and the reviewer, who sign. */
  userId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(200),
  role: z.enum(TEAM_ROLES),
  /** A team member who also acts as the sector expert (accreditation 5.4.6). */
  alsoSectorExpert: z.boolean().optional(),
  /** Not on the agency's payroll. Needs a written agreement (5.4.2). */
  external: z.boolean().optional(),
  agreementReference: z.string().trim().max(200).optional(),
  credentials: z.array(CredentialSchema).max(20),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const TeamContentSchema = z.object({
  members: z.array(TeamMemberSchema).min(1).max(40),
  notes: z.string().trim().max(2000).optional(),
});
export type TeamContent = z.infer<typeof TeamContentSchema>;

export interface TeamRules {
  minTeamSize: number;
  requireSectorExpert: boolean;
  minSectorYears: number;
  requireIndependentReviewer: boolean;
  /** Credentials each role needs. */
  credentials: Partial<Record<TeamRole, CredentialKind[]>>;
  citation: string;
}

export const CCTS_TEAM_RULES: TeamRules = {
  minTeamSize: 4,
  requireSectorExpert: true,
  minSectorYears: 10,
  requireIndependentReviewer: true,
  credentials: {
    lead_verifier: ["bee_accredited_energy_auditor", "iso_14064_lead_verifier"],
    verifier: ["bee_certified_energy_auditor", "iso_14064_lead_verifier"],
    independent_reviewer: ["bee_accredited_energy_auditor", "iso_14064_lead_verifier"],
  },
  citation: "ACVA accreditation procedure (v1.0, July 2024) Table 3, 4.3.3, 4.4.3-4.4.4, 5.4.2-5.4.6; Detailed Procedure 6(7), 6(15)",
};

/** ISO 14064-3:2006 A.2.2.3: one team leader. Nothing else is required without a programme rule. */
export const ISO_TEAM_RULES: TeamRules = {
  minTeamSize: 1,
  requireSectorExpert: false,
  minSectorYears: 0,
  requireIndependentReviewer: false,
  credentials: {},
  citation: "ISO 14064-3:2006 A.2.2.3",
};

export function teamRulesForScheme(scheme: string | null | undefined): TeamRules {
  return scheme === "CCTS" ? CCTS_TEAM_RULES : ISO_TEAM_RULES;
}

/** CCTS needs a recorded team before planning is approved and before sign-off. */
export function teamRequired(scheme: string | null | undefined): boolean {
  return scheme === "CCTS";
}

export interface TeamBlocker {
  code: string;
  message: string;
}

export interface TeamOutcome {
  outcome: "complete" | "incomplete";
  blockers: TeamBlocker[];
}

const holds = (m: TeamMember, kind: CredentialKind, today: string) =>
  m.credentials.some((c) => c.kind === kind && (!c.validUntil || c.validUntil >= today));

/** The team against the programme's rules. `today` is YYYY-MM-DD, passed in so the check is pure. */
export function evaluateTeam(team: TeamContent, scheme: string | null | undefined, today: string): TeamOutcome {
  const rules = teamRulesForScheme(scheme);
  const blockers: TeamBlocker[] = [];
  const onTeam = team.members.filter((m) => m.role !== "independent_reviewer");
  const leads = onTeam.filter((m) => m.role === "lead_verifier");
  const reviewers = team.members.filter((m) => m.role === "independent_reviewer");

  if (leads.length !== 1) {
    blockers.push({ code: "team_leader", message: `Name exactly one lead verifier as team leader (${leads.length} named).` });
  }
  if (onTeam.length < rules.minTeamSize) {
    blockers.push({
      code: "team_size",
      message: `The team needs at least ${rules.minTeamSize} people, not counting the independent reviewer (${onTeam.length} named; ${rules.citation}).`,
    });
  }
  if (rules.requireSectorExpert) {
    const experts = onTeam.filter((m) => m.role === "sector_expert" || m.alsoSectorExpert);
    const qualified = experts.filter((m) =>
      m.credentials.some((c) => c.kind === "sector_experience" && (c.years ?? 0) >= rules.minSectorYears)
    );
    if (experts.length === 0) {
      blockers.push({ code: "sector_expert", message: "Name a sector expert, or mark a team member who qualifies as one." });
    } else if (qualified.length === 0) {
      blockers.push({
        code: "sector_expert_experience",
        message: `The sector expert needs at least ${rules.minSectorYears} years of process experience in the sector, recorded as a credential.`,
      });
    }
  }
  if (rules.requireIndependentReviewer && reviewers.length !== 1) {
    blockers.push({ code: "reviewer", message: `Name one independent reviewer (${reviewers.length} named; ${rules.citation}).` });
  }
  for (const r of reviewers) {
    if (r.userId && onTeam.some((m) => m.userId === r.userId)) {
      blockers.push({ code: "reviewer_on_team", message: `${r.name} is on the team and cannot be its independent reviewer.` });
    }
  }
  for (const m of [...leads, ...reviewers]) {
    if (!m.userId) {
      blockers.push({ code: "signer_account", message: `${m.name} signs, so link them to a firm account.` });
    }
  }
  for (const m of team.members) {
    for (const kind of rules.credentials[m.role] ?? []) {
      if (!holds(m, kind, today)) {
        blockers.push({
          code: "credential",
          message: `${m.name} (${TEAM_ROLE_LABEL[m.role]}) needs a current ${kind.replace(/_/g, " ")} credential.`,
        });
      }
    }
    if (m.external && !(m.agreementReference && m.agreementReference.length >= 3)) {
      blockers.push({
        code: "external_agreement",
        message: `${m.name} is external: record the written agreement that covers their qualifications and conflicts of interest.`,
      });
    }
  }
  const ids = team.members.map((m) => m.userId).filter(Boolean);
  if (new Set(ids).size !== ids.length) {
    blockers.push({ code: "duplicate", message: "The same account is named twice." });
  }
  return { outcome: blockers.length ? "incomplete" : "complete", blockers };
}

export function teamContentHash(team: TeamContent): string {
  return hashCanonical(team);
}

export type TeamStatus = "not_required" | "missing" | "incomplete" | "complete";

export interface TeamState {
  status: TeamStatus;
  blocks: boolean;
  message: string | null;
  leadUserId: string | null;
  reviewerUserId: string | null;
}

export function evaluateTeamState(args: {
  required: boolean;
  latest: { outcome: "complete" | "incomplete"; content: unknown } | null;
}): TeamState {
  const parsed = args.latest ? TeamContentSchema.safeParse(args.latest.content) : null;
  const team = parsed?.success ? parsed.data : null;
  const leadUserId = team?.members.find((m) => m.role === "lead_verifier")?.userId ?? null;
  const reviewerUserId = team?.members.find((m) => m.role === "independent_reviewer")?.userId ?? null;
  if (!args.latest || !team) {
    return args.required
      ? { status: "missing", blocks: true, message: "No verification team is recorded (ACVA accreditation 5.4; Detailed Procedure 6(7)).", leadUserId, reviewerUserId }
      : { status: "not_required", blocks: false, message: null, leadUserId, reviewerUserId };
  }
  if (args.latest.outcome === "incomplete") {
    return {
      status: "incomplete",
      blocks: args.required,
      message: "The recorded team does not meet the programme's rules. Complete it on the Plan page.",
      leadUserId,
      reviewerUserId,
    };
  }
  return { status: "complete", blocks: false, message: null, leadUserId, reviewerUserId };
}

export class TeamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeamError";
  }
}

export function assertTeamComplete(state: TeamState): void {
  if (state.blocks && state.message) throw new TeamError(state.message);
}

/**
 * When a team is recorded, the person signing in a role must be the one the team names for it.
 * A lead signs as the team leader; a reviewer as the named independent reviewer (6(15)).
 */
export function assertSignerOnTeam(state: TeamState, role: "lead_verifier" | "independent_reviewer", userId: string): void {
  assertTeamComplete(state);
  if (state.status !== "complete") return;
  const named = role === "lead_verifier" ? state.leadUserId : state.reviewerUserId;
  if (named && named !== userId) {
    throw new TeamError(
      role === "lead_verifier"
        ? "Only the team leader named for this engagement can sign as lead verifier."
        : "Only the independent reviewer named for this engagement can review or sign as reviewer (Detailed Procedure 6(15))."
    );
  }
}
