/**
 * Materiality assessment (ISO 14064-3:2019 5.1.7 and 6.3.1; CCTS Detailed Procedure 6(12)-(14)).
 *
 * The opinion is about the responsible party's GHG statement, not about VerifyStack's own
 * calculation. So this module puts three things side by side:
 *
 *   1. the statement as reported (declared values at `statement.*`),
 *   2. the verifier's recalculation (the latest calculation run),
 *   3. the open misstatements from every finding producer.
 *
 * and tests two things against the agreed threshold:
 *
 *   - the recalculation difference: reported minus recalculated, per category;
 *   - the aggregate of open misstatements, netted within a category only when every item has a
 *     direction, never netted across direct and indirect.
 *
 * The two overlap (a finding usually explains part of the recalculation difference), so they are
 * not added; each is tested on its own and either can make the statement materially misstated.
 * Not done yet: scaling an error found in a sample to the whole population (findings do not record
 * what share was tested). Code computes every figure here; a person decides what they mean.
 */
import type { ClassifiedFinding, EmissionCategory } from "../findings/classify";
import type { ProjectedMisstatement } from "../sampling/projection";

export type Category = "direct" | "indirect";

export interface ReportedStatement {
  /** tCO2e. */
  direct: number | null;
  indirect: number | null;
  /** Exported energy and other deductions, tCO2e, as a positive number. */
  deductions: number | null;
  total: number | null;
  /** Tonnes of equivalent output. */
  output: number | null;
}

export interface Recalculation {
  direct: number;
  indirect: number;
  deductions: number;
  total: number;
  output: number;
  gei: number;
}

export interface MaterialityTerms {
  quantitativePct: number;
  /** `total`: the total only. `per_category`: the total, and direct and indirect each. */
  basis: "total" | "per_category";
}

export interface CategoryComparison {
  category: Category | "total" | "output";
  reported: number | null;
  recalculated: number | null;
  /** reported minus recalculated. */
  difference: number | null;
  /** difference as % of reported. */
  pct: number | null;
}

export interface AggregateBucket {
  /** `total` is always present; `direct` and `indirect` follow it on the per-category basis. */
  bucket: Category | "total";
  /** The base the threshold is a share of, tCO2e. */
  base: number;
  threshold: number;
  /** Open misstatements, netted as allowed, tCO2e (absolute). */
  misstatements: number;
  /** |recalculation difference| for this bucket, tCO2e, or null without a statement. */
  recalculationDifference: number | null;
  exceeded: boolean;
}

export interface MaterialityAssessment {
  ready: boolean;
  /** Why the assessment cannot conclude: missing terms, run or statement. */
  missing: string[];
  pct: number | null;
  basis: "total" | "per_category" | null;
  baseSource: "statement" | "recalculation" | null;
  comparisons: CategoryComparison[];
  buckets: AggregateBucket[];
  quantitativeExceeded: boolean;
  /** Output (denominator) misstatements, tonnes, absolute; they move the intensity, not emissions. */
  outputMisstatementT: number;
  outputMisstatementPct: number | null;
  openScopeLimitations: ClassifiedFinding[];
  openNonConformities: ClassifiedFinding[];
  openMisstatements: ClassifiedFinding[];
  /** Misstatements with no tCO2e size: they cannot be summed and must be sized or explained. */
  unquantifiedMisstatements: ClassifiedFinding[];
  /** Errors found in samples, projected to their source (ISO 14064-3 6.3.1). Signed tCO2e, or t for output. */
  projectedMisstatements: ProjectedMisstatement[];
  /** Planned tests not done, or records not found: the evidence is not yet sufficient. */
  insufficientEvidence: string[];
  /** Data controls whose latest test found a deviation. */
  controlDeviations: string[];
  qualitative: string[];
  notes: string[];
}

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Net within one category: signed items offset each other; unsigned items only add. */
function netCategory(items: ClassifiedFinding[], projectedSigned = 0): number {
  let signedSum = projectedSigned;
  let unsigned = 0;
  for (const f of items) {
    if (f.magnitudeT === null) continue;
    if (f.signed) signedSum += f.magnitudeT;
    else unsigned += Math.abs(f.magnitudeT);
  }
  return Math.abs(signedSum) + unsigned;
}

export function assessMateriality(args: {
  terms: MaterialityTerms | null;
  statement: ReportedStatement | null;
  recalculation: Recalculation | null;
  findings: ClassifiedFinding[];
  projected?: ProjectedMisstatement[];
  insufficientEvidence?: string[];
  controlDeviations?: string[];
}): MaterialityAssessment {
  const projectedAll = args.projected ?? [];
  const projectedIn = (c: EmissionCategory) => projectedAll.filter((p) => p.category === c).reduce((a, p) => a + p.magnitudeT, 0);
  const { terms, statement, recalculation } = args;
  const open = args.findings.filter((f) => f.open);
  const openMisstatements = open.filter((f) => f.kind === "misstatement");
  const openScopeLimitations = open.filter((f) => f.kind === "scope_limitation");
  const openNonConformities = open.filter((f) => f.kind === "non_conformity");
  const unquantifiedMisstatements = openMisstatements.filter(
    (f) => f.magnitudeT === null && f.category !== "output"
  );

  const missing: string[] = [];
  const notes: string[] = [];
  if (!terms) missing.push("No engagement terms, so no agreed materiality threshold.");
  if (!recalculation) missing.push("No calculation run, so no recalculated emissions.");
  const hasStatement =
    statement !== null && (statement.total !== null || statement.direct !== null || statement.indirect !== null);
  if (!hasStatement) {
    missing.push(
      "The reported GHG statement is not recorded. Enter the entity's reported direct, indirect and total emissions and output, from the E2 form or GHG emissions report."
    );
  }

  const comparisons: CategoryComparison[] = [];
  const cmp = (category: CategoryComparison["category"], reported: number | null, recalculated: number | null) => {
    const difference = reported !== null && recalculated !== null ? r6(reported - recalculated) : null;
    const pct = difference !== null && reported ? r6((difference / reported) * 100) : null;
    comparisons.push({ category, reported, recalculated, difference, pct });
  };
  const reportedTotal =
    statement?.total ??
    (statement?.direct !== null && statement?.direct !== undefined && statement?.indirect !== null && statement?.indirect !== undefined
      ? r6(statement.direct + statement.indirect - (statement.deductions ?? 0))
      : null);
  if (recalculation || hasStatement) {
    cmp("direct", statement?.direct ?? null, recalculation ? recalculation.direct - recalculation.deductions : null);
    cmp("indirect", statement?.indirect ?? null, recalculation?.indirect ?? null);
    cmp("total", reportedTotal, recalculation?.total ?? null);
    cmp("output", statement?.output ?? null, recalculation?.output ?? null);
  }
  if (recalculation && recalculation.deductions > 0) {
    notes.push("Recalculated direct emissions are shown net of deductions, so they compare with a statement that reports net direct emissions.");
  }

  const byCat = (c: EmissionCategory) => openMisstatements.filter((f) => f.category === c);
  const netDirect = netCategory(byCat("direct"), projectedIn("direct"));
  const netIndirect = netCategory(byCat("indirect"), projectedIn("indirect"));
  // A misstatement with no category still affects emissions; it is counted with direct, conservatively.
  const netUncategorised = netCategory(byCat("none"));
  const outputItems = byCat("output").filter((f) => f.magnitudeT !== null);
  const outputMisstatementT =
    outputItems.reduce((a, f) => a + Math.abs(f.magnitudeT!), 0) + Math.abs(projectedIn("output"));
  if (byCat("output").length > outputItems.length) {
    notes.push("Some output misstatements have no size; the output misstatement total leaves them out.");
  }

  const buckets: AggregateBucket[] = [];
  let baseSource: MaterialityAssessment["baseSource"] = null;
  if (terms && (reportedTotal !== null || recalculation)) {
    const pct = terms.quantitativePct;
    const fromStatement = reportedTotal !== null;
    baseSource = fromStatement ? "statement" : "recalculation";
    if (!fromStatement) notes.push("The threshold is set on the recalculated total because no reported total is recorded.");
    const diffOf = (c: CategoryComparison["category"]) => {
      const d = comparisons.find((x) => x.category === c)?.difference;
      return d === null || d === undefined ? null : Math.abs(d);
    };
    // The total is always tested: CCTS 6(12) sets materiality on total emissions. The
    // per-category basis adds a test for direct and indirect each, so a large error in the
    // smaller category cannot hide inside the total.
    {
      const base = fromStatement ? reportedTotal! : recalculation!.total;
      const threshold = r6((Math.abs(base) * pct) / 100);
      const misstatements = r6(netDirect + netIndirect + netUncategorised);
      const recalculationDifference = diffOf("total");
      buckets.push({
        bucket: "total",
        base,
        threshold,
        misstatements,
        recalculationDifference,
        exceeded: misstatements > threshold || (recalculationDifference ?? 0) > threshold,
      });
    }
    if (terms.basis === "per_category") {
      const cats: { c: Category; reported: number | null; recalc: number | null; net: number }[] = [
        {
          c: "direct",
          reported: statement?.direct ?? null,
          recalc: recalculation ? recalculation.direct - recalculation.deductions : null,
          net: netDirect + netUncategorised,
        },
        { c: "indirect", reported: statement?.indirect ?? null, recalc: recalculation?.indirect ?? null, net: netIndirect },
      ];
      for (const k of cats) {
        const base = k.reported ?? k.recalc;
        if (base === null) continue;
        const threshold = r6((Math.abs(base) * pct) / 100);
        const recalculationDifference = diffOf(k.c);
        buckets.push({
          bucket: k.c,
          base,
          threshold,
          misstatements: r6(k.net),
          recalculationDifference,
          exceeded: k.net > threshold || (recalculationDifference ?? 0) > threshold,
        });
      }
    }
  }

  const qualitative: string[] = [];
  if (unquantifiedMisstatements.length) {
    qualitative.push(
      `${unquantifiedMisstatements.length} open misstatement(s) have no size in tCO2e, so they are not in the sum: ${unquantifiedMisstatements
        .map((f) => f.ruleId)
        .join(", ")}. Size them or explain why they are immaterial.`
    );
  }
  if (openScopeLimitations.length) {
    qualitative.push(`${openScopeLimitations.length} open scope limitation(s): evidence not yet provided.`);
  }
  if (openNonConformities.length) {
    qualitative.push(`${openNonConformities.length} open non-conformity(ies) with the criteria or the monitoring plan.`);
  }
  if (projectedAll.length) {
    notes.push(`Sample errors projected to their source: ${projectedAll.map((p) => `${p.label} ${r6(p.magnitudeT)}`).join("; ")}. Each is an estimate from the tested records.`);
  }
  const insufficientEvidence = args.insufficientEvidence ?? [];
  if (insufficientEvidence.length) qualitative.push(`Evidence not yet sufficient: ${insufficientEvidence.join(" ")}`);
  const controlDeviations = args.controlDeviations ?? [];
  if (controlDeviations.length) qualitative.push(`Data controls with a deviation: ${controlDeviations.join(", ")}.`);
  const reportedOutput = statement?.output ?? recalculation?.output ?? null;
  const outputMisstatementPct = reportedOutput ? r6((outputMisstatementT / reportedOutput) * 100) : null;
  if (outputMisstatementPct !== null && outputMisstatementPct > 0) {
    qualitative.push(
      `Output misstatements total ${r6(outputMisstatementT)} t, ${outputMisstatementPct}% of output; the intensity moves by about the same share.`
    );
  }

  return {
    ready: missing.length === 0,
    missing,
    pct: terms?.quantitativePct ?? null,
    basis: terms?.basis ?? null,
    baseSource,
    comparisons,
    buckets,
    quantitativeExceeded: buckets.some((b) => b.exceeded),
    outputMisstatementT: r6(outputMisstatementT),
    outputMisstatementPct,
    openScopeLimitations,
    openNonConformities,
    openMisstatements,
    unquantifiedMisstatements,
    projectedMisstatements: projectedAll,
    insufficientEvidence,
    controlDeviations,
    qualitative,
    notes,
  };
}

/** Recalculation figures in tonnes from a stored GEI run result (kgCO2e quantities). */
export function recalculationFromRun(result: unknown): Recalculation | null {
  const r = result as {
    scope1?: { value?: number };
    scope2?: { value?: number };
    deductions?: { value?: number };
    totalEmissions?: { value?: number };
    production?: { value?: number };
    gei?: number;
  } | null;
  if (!r || typeof r.totalEmissions?.value !== "number" || typeof r.production?.value !== "number") return null;
  return {
    direct: (r.scope1?.value ?? 0) / 1000,
    indirect: (r.scope2?.value ?? 0) / 1000,
    deductions: (r.deductions?.value ?? 0) / 1000,
    total: r.totalEmissions.value / 1000,
    output: r.production.value,
    gei: r.gei ?? 0,
  };
}

/** Declared-value paths the reported statement is read from. */
export const STATEMENT_PATHS = {
  direct: "statement.directEmissions",
  indirect: "statement.indirectEmissions",
  deductions: "statement.deductions",
  total: "statement.totalEmissions",
  output: "statement.output",
} as const;

export const STATEMENT_LABELS: Record<keyof typeof STATEMENT_PATHS, string> = {
  direct: "Direct emissions (tCO2e)",
  indirect: "Indirect emissions (tCO2e)",
  deductions: "Deductions, e.g. exported electricity (tCO2e)",
  total: "Total emissions (tCO2e)",
  output: "Equivalent output (t)",
};

const TO_TONNES: Record<string, number> = { tco2e: 1, tco2: 1, t: 1, kgco2e: 0.001, kgco2: 0.001, kg: 0.001, ktco2e: 1000, kt: 1000 };

/** Build the statement from declared values. A unit it cannot read leaves that figure out, and says so. */
export function statementFromDeclared(
  rows: { field_path: string; value_json: unknown; unit: string | null }[],
  notes: string[] = []
): ReportedStatement {
  const read = (path: string): number | null => {
    const row = rows.find((r) => r.field_path === path);
    if (!row) return null;
    const n = typeof row.value_json === "number" ? row.value_json : Number(String(row.value_json).replace(/,/g, ""));
    if (!Number.isFinite(n)) return null;
    const unit = (row.unit ?? (path === STATEMENT_PATHS.output ? "t" : "tCO2e")).replace(/\s+/g, "").toLowerCase();
    const k = TO_TONNES[unit];
    if (k === undefined) {
      notes.push(`"${path}" is declared in "${row.unit}", which is not read; record it in tCO2e (or t for output).`);
      return null;
    }
    return n * k;
  };
  return {
    direct: read(STATEMENT_PATHS.direct),
    indirect: read(STATEMENT_PATHS.indirect),
    deductions: read(STATEMENT_PATHS.deductions),
    total: read(STATEMENT_PATHS.total),
    output: read(STATEMENT_PATHS.output),
  };
}
