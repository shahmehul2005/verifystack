/**
 * Is the entity's information complete enough to plan on?
 *
 * CCTS Detailed Procedure 6(5) names what the entity supplies: the baseline and compliance-year
 * pro forma, the GHG emissions report, the latest monitoring plan and the SOPs. ISO 14064-3:2006
 * 4.4.1 says that when the information is not enough to review, the verifier does not proceed.
 * Which slots hold those documents is pack data (`EvidenceSlot.readiness`). The GHG emissions
 * report is the reported statement's source document, so a recorded statement with a source stands
 * for it.
 */
import type { EvidenceSlot } from "../packs/types";

export function readinessMissing(args: {
  slots: readonly EvidenceSlot[] | undefined;
  assignedSlots: readonly (string | null)[];
  statement: { recorded: boolean; hasSource: boolean };
}): string[] {
  const out: string[] = [];
  if (!args.statement.recorded) {
    out.push("the entity's reported GHG statement (initial version)");
  } else if (!args.statement.hasSource) {
    out.push("the source document of the reported statement (GHG emissions report or E2 form)");
  }
  const filled = new Set(args.assignedSlots.filter(Boolean));
  for (const s of args.slots ?? []) {
    if (s.readiness && !filled.has(s.id)) out.push(s.label);
  }
  return out;
}
