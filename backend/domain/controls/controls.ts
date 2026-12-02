/**
 * Tests of the entity's data controls (CCTS Detailed Procedure 5(20), 6(8)(vii), 6(10)(i);
 * ISO 14064-3:2006 4.5, A.2.5). The latest test of a control is its state. A deviation raises
 * control risk in the plan and is listed in the opinion's qualitative considerations.
 */
import { z } from "zod";
import { CONTROL_CATALOGUE, CONTROL_METHODS, CONTROL_RESULTS, type ControlResult } from "./controlsOptions";
export * from "./controlsOptions";

export const ControlTestInputSchema = z
  .object({
    controlKey: z.string().min(1).max(60),
    description: z.string().trim().min(10).max(2000),
    method: z.enum(CONTROL_METHODS),
    result: z.enum(CONTROL_RESULTS),
    note: z.string().trim().max(4000),
    documentIds: z.array(z.string().uuid()).max(20),
  })
  .refine((v) => v.result !== "deviation" || v.note.length >= 10, {
    message: "Describe the deviation (at least 10 characters).",
    path: ["note"],
  });
export type ControlTestInput = z.infer<typeof ControlTestInputSchema>;

export function isKnownControl(key: string): boolean {
  return CONTROL_CATALOGUE.some((c) => c.key === key);
}

export interface ControlTestRow {
  control_key: string;
  result: ControlResult;
  note: string;
  created_at: string;
}

export interface ControlsSummary {
  /** Latest result per control key. */
  latest: Map<string, ControlTestRow>;
  deviations: string[];
  /** Planned for testing, no test recorded yet. */
  untested: string[];
}

/** Rows in any order; the newest per key wins. */
export function summariseControls(rows: ControlTestRow[], planned: string[] = []): ControlsSummary {
  const latest = new Map<string, ControlTestRow>();
  for (const r of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) latest.set(r.control_key, r);
  const label = (k: string) => CONTROL_CATALOGUE.find((c) => c.key === k)?.label ?? k;
  return {
    latest,
    deviations: [...latest.values()].filter((r) => r.result === "deviation").map((r) => label(r.control_key)),
    untested: planned.filter((k) => !latest.has(k)).map(label),
  };
}
