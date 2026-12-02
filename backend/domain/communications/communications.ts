/**
 * The record of interactions with the entity (CCTS Detailed Procedure 6(16)(iii); ISO 14064-3:2006
 * A.2.10.4) and the sign-off checks that read it.
 *
 * CCTS governs where it speaks: the team roles go to the entity before the work starts (6(7)) and
 * at least one site visit is made (6(9)). ISO fills the rest and is recorded, not enforced, where
 * CCTS has its own route: a draft report for factual review (A.2.9.1.3) sits beside CCTS 6(17),
 * which has the entity correct material issues before the report.
 */
import { z } from "zod";
import { COMMUNICATION_KINDS, type CommunicationKind } from "./communicationsOptions";
export * from "./communicationsOptions";

export const CommunicationInputSchema = z.object({
  kind: z.enum(COMMUNICATION_KINDS),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date"),
  attendees: z.string().trim().max(1000),
  summary: z.string().trim().min(10).max(8000),
  /** Plan or team version the notice was about. */
  referenceVersion: z.number().int().positive().nullable(),
  findingIds: z.array(z.string().uuid()).max(50),
  documentIds: z.array(z.string().uuid()).max(20),
});
export type CommunicationInput = z.infer<typeof CommunicationInputSchema>;

export interface CommunicationRow {
  kind: CommunicationKind;
  occurred_on: string;
}

export interface SiteVisitRow {
  status: "planned" | "in_progress" | "completed" | "cancelled";
}

export class CommunicationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommunicationError";
  }
}

/** What CCTS requires on record before sign-off. Empty for other schemes. */
export function conductBlockers(args: {
  scheme: string | null | undefined;
  communications: CommunicationRow[];
  visits: SiteVisitRow[];
}): string[] {
  if (args.scheme !== "CCTS") return [];
  const out: string[] = [];
  if (!args.communications.some((c) => c.kind === "team_notified")) {
    out.push("Record that the team and their roles were sent to the entity before the work started (Detailed Procedure 6(7)).");
  }
  if (!args.visits.some((v) => v.status === "completed")) {
    out.push("Mark at least one site visit completed (Detailed Procedure 6(9)).");
  }
  return out;
}

export function assertConductAllowsSignoff(blockers: string[]): void {
  if (blockers.length) throw new CommunicationError(blockers.join(" "));
}
