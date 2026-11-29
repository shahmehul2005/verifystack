/**
 * Engagement stage manager (DFD 1.5).
 *
 * A stage is where an engagement sits in the scheme's commercial and review
 * journey. It is a coarse tracker for the firm, separate from two things that
 * already exist and are not changed by it: the engagement status (setup to
 * submitted) and the ADEETIE phase (IGEA, DPR, M&V), which gate calculation and
 * sign-off. Moving a stage never unlocks or locks anything.
 *
 * The stage list comes from the pack. ADEETIE's follows the official sequence
 * (see ADEETIE_STAGES). CCTS's annual cycle is not defined, so CCTS packs carry
 * no stage list and the tracker does not appear for them; the register records
 * it as open.
 */

export interface StageDef {
  id: string;
  label: string;
  /**
   * The ADEETIE phase this stage is part of, for display grouping only. Set only
   * on stages where the firm does the work. A stage that records someone else's
   * decision carries none, because the firm can close its own pass before that
   * decision arrives, and a phase here would then show a false mismatch.
   */
  phase?: "IGEA" | "DPR" | "MV";
}

/**
 * ADEETIE stages, in order.
 *
 * The sequence is the one in the Implementation Guidelines, section 15 (March
 * 2026, pp. 11-12), which the Operational Guidelines (27 March 2025) follow:
 *
 *   EOI             15(a)  Expression of interest on the portal
 *   IGEA            15(b)  Investment grade energy audit by an empanelled agency
 *   DPR_DRAFT,      15(c)  The agency prepares the DPR. Draft, review and final are
 *   DPR_REVIEW,            the firm's own steps; they were in the list before the
 *   DPR_FINAL              guidelines were read and are kept so no stored id changes.
 *   DPR_APPROVED    15(d)  The competent committee approves; BEE informs the MSME
 *   LOAN            15(e)  Loan application and sanction, after DPR approval
 *   IMPLEMENTATION  15(f)  The MSME implements and informs the PMU on completion
 *   MV              15(g)  M&V by the agency BEE engages; report to the PMU
 *   MV_ACCEPTED     15(h)  M&V report approved (the Technical Committee accepts MRV
 *                          reports: Operational Guidelines, Institutional Framework)
 *   SUBVENTION      15(h)  BEE/PMU direct the lender to start the interest subvention
 *
 * Ids are stored as text on engagements and in stage events. Add a stage by
 * inserting it; never rename or remove an id. See ADR 0027.
 *
 * Whether DPR_DRAFT, DPR_REVIEW and DPR_FINAL mean what the firm thought they
 * meant when they were written is an open question for the domain reviewer
 * (regulatory register, section 9).
 */
export const ADEETIE_STAGES: readonly StageDef[] = [
  { id: "EOI", label: "Expression of interest" },
  { id: "IGEA", label: "Investment grade energy audit", phase: "IGEA" },
  { id: "DPR_DRAFT", label: "DPR draft", phase: "DPR" },
  { id: "DPR_REVIEW", label: "DPR review", phase: "DPR" },
  { id: "DPR_FINAL", label: "DPR final", phase: "DPR" },
  { id: "DPR_APPROVED", label: "DPR approved" },
  { id: "LOAN", label: "Loan" },
  { id: "IMPLEMENTATION", label: "Implementation" },
  { id: "MV", label: "Measurement and verification", phase: "MV" },
  { id: "MV_ACCEPTED", label: "M&V accepted" },
  { id: "SUBVENTION", label: "Interest subvention" },
  { id: "CLOSED", label: "Closed" },
];

export class StageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StageError";
  }
}

export function stageIndex(stages: readonly StageDef[], id: string): number {
  return stages.findIndex((s) => s.id === id);
}

export function stageLabel(stages: readonly StageDef[], id: string | null | undefined): string {
  if (!id) return "Not set";
  return stages.find((s) => s.id === id)?.label ?? id;
}

/** The stage a new engagement starts in: the first of the list. */
export function initialStage(stages: readonly StageDef[] | undefined): string | null {
  return stages && stages.length > 0 ? stages[0]!.id : null;
}

/**
 * Forward moves go one stage at a time so nothing is skipped silently. A move
 * back needs a reason on the record. Closed is final.
 */
export function assertStageMove(
  stages: readonly StageDef[],
  from: string | null,
  to: string,
  note?: string
): "forward" | "back" {
  const toIdx = stageIndex(stages, to);
  if (toIdx < 0) throw new StageError(`"${to}" is not a stage of this scheme.`);
  const fromIdx = from === null ? -1 : stageIndex(stages, from);
  if (from !== null && fromIdx < 0) throw new StageError(`The current stage "${from}" is not in this scheme's list.`);
  if (toIdx === fromIdx) throw new StageError("The engagement is already in that stage.");
  if (from !== null && from === stages[stages.length - 1]!.id) {
    throw new StageError("A closed engagement cannot change stage.");
  }
  if (toIdx === fromIdx + 1) return "forward";
  if (toIdx < fromIdx) {
    if (!note || note.trim().length < 5) {
      throw new StageError("Say why the engagement is moving back a stage.");
    }
    return "back";
  }
  throw new StageError(
    `Stages move one step at a time. Next is "${stages[fromIdx + 1]!.label}".`
  );
}

/** Whether the stage and the ADEETIE phase tell the same story. Shown as a hint, never enforced. */
export function stagePhaseMismatch(
  stages: readonly StageDef[],
  stage: string | null,
  phase: "IGEA" | "DPR" | "MV" | null
): string | null {
  const def = stages.find((s) => s.id === stage);
  if (!def?.phase || !phase || def.phase === phase) return null;
  return `The stage is "${def.label}" but the engagement is in the ${phase} phase.`;
}
