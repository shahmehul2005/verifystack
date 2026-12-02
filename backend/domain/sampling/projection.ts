/**
 * From tested sample records to what they mean for the statement.
 *
 * CCTS asks for a data sampling plan (Detailed Procedure 6(8)(v)) and an assessment of material
 * impact (6(13)) but sets no projection method. ISO 14064-3 fills it: errors found in a sample are
 * extrapolated to the population (2019 6.3.1; 2006 A.2.4.6 treats sampling as risk-based and
 * iterative). The method here is a ratio estimate, chosen because it needs only what a verifier
 * records: for each source, the net error in the tested records as a share of their reported
 * values, applied to the source's recalculated emissions. It is an estimate, labelled as one.
 *
 * A planned record not yet tested, or one that could not be found in the source, is a gap in the
 * evidence, not a number: it is reported as insufficient evidence and keeps an unmodified opinion
 * closed until it is resolved.
 */
import type { EmissionCategory } from "../findings/classify";

export interface SampleTestRow {
  stream_id: string;
  item_ref: string;
  result: "agrees" | "differs" | "not_found";
  reported_value: number | null;
  verified_value: number | null;
  created_at: string;
}

export interface PlannedSource {
  streamId: string;
  label: string;
  sampleSize: number;
  population: number;
}

export interface RunStream {
  streamId: string;
  label: string;
  /** tCO2e, positive. For the output denominator, tonnes of product. */
  amount: number;
  category: EmissionCategory;
  /** A deduction (exported electricity): an overstated deduction understates emissions. */
  deducted: boolean;
}

export interface SourceProjection {
  streamId: string;
  label: string;
  planned: number;
  tested: number;
  differing: number;
  notFound: number;
  /** Net (reported - verified) / reported over tested records with both values. Null with none. */
  errorRatio: number | null;
  /** Signed: positive means the statement is overstated. tCO2e, or t for output. Null without a run stream. */
  projected: number | null;
  category: EmissionCategory;
  basis: string;
}

export interface ProjectedMisstatement {
  streamId: string;
  label: string;
  category: EmissionCategory;
  magnitudeT: number;
  basis: string;
}

export interface SamplingEvaluation {
  sources: SourceProjection[];
  projected: ProjectedMisstatement[];
  insufficientEvidence: string[];
}

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Latest row per (stream, item). */
export function latestTests(rows: SampleTestRow[]): SampleTestRow[] {
  const byKey = new Map<string, SampleTestRow>();
  for (const r of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    byKey.set(`${r.stream_id}\u0000${r.item_ref}`, r);
  }
  return [...byKey.values()];
}

export function evaluateSampling(args: {
  planned: PlannedSource[];
  tests: SampleTestRow[];
  runStreams: RunStream[];
}): SamplingEvaluation {
  const tests = latestTests(args.tests);
  const sources: SourceProjection[] = [];
  const projected: ProjectedMisstatement[] = [];
  const insufficientEvidence: string[] = [];

  for (const p of args.planned) {
    const mine = tests.filter((t) => t.stream_id === p.streamId);
    const valued = mine.filter((t) => t.result !== "not_found" && t.reported_value !== null && t.verified_value !== null);
    const reportedSum = valued.reduce((a, t) => a + Number(t.reported_value), 0);
    const errorSum = valued.reduce((a, t) => a + (Number(t.reported_value) - Number(t.verified_value)), 0);
    // Kept unrounded for the projection; rounded only where it is shown.
    const rawRatio = valued.length && reportedSum !== 0 ? errorSum / reportedSum : null;
    const errorRatio = rawRatio === null ? null : r6(rawRatio);
    const stream = args.runStreams.find((s) => s.streamId === p.streamId) ?? null;
    const differing = mine.filter((t) => t.result === "differs").length;
    const notFound = mine.filter((t) => t.result === "not_found").length;
    let value: number | null = null;
    let basis = "";
    if (stream && rawRatio !== null) {
      value = r6(rawRatio * stream.amount * (stream.deducted ? -1 : 1));
      basis = `${valued.length} tested record(s) differ by ${r6(errorSum)} on ${r6(reportedSum)} reported (${r6(rawRatio * 100)}%), applied to ${r6(stream.amount)} ${stream.category === "output" ? "t" : "tCO2e"}${stream.deducted ? ", a deduction, so the sign is reversed" : ""}.`;
    } else if (!stream) {
      basis = "No stream with this id in the latest run, so the error cannot be projected.";
    }
    sources.push({
      streamId: p.streamId,
      label: p.label,
      planned: p.sampleSize,
      tested: mine.length,
      differing,
      notFound,
      errorRatio,
      projected: value,
      category: stream?.category ?? "none",
      basis,
    });
    if (value !== null && value !== 0) {
      projected.push({ streamId: p.streamId, label: p.label, category: stream!.category, magnitudeT: value, basis });
    }
    if (mine.length < p.sampleSize) {
      insufficientEvidence.push(`${p.label}: ${mine.length} of ${p.sampleSize} planned records tested.`);
    }
    if (notFound > 0) {
      insufficientEvidence.push(`${p.label}: ${notFound} sampled record(s) could not be found in the source.`);
    }
    if (differing > 0 && !stream) {
      insufficientEvidence.push(`${p.label}: differences found but no run stream to project them onto.`);
    }
  }
  return { sources, projected, insufficientEvidence };
}

/** Streams of a stored GEI run result, in tonnes, with their category. */
export function runStreamsFromResult(result: unknown): RunStream[] {
  const r = result as {
    streams?: { streamId: string; label: string; scope: 1 | 2; emissions: { value: number }; deducted?: boolean }[];
    production?: { value: number };
  } | null;
  if (!r?.streams) return [];
  const out: RunStream[] = r.streams.map((s) => ({
    streamId: s.streamId,
    label: s.label,
    amount: (s.emissions?.value ?? 0) / 1000,
    category: s.deducted ? "direct" : s.scope === 2 ? "indirect" : "direct",
    deducted: Boolean(s.deducted),
  }));
  if (typeof r.production?.value === "number") {
    out.push({ streamId: "production", label: "Equivalent output", amount: r.production.value, category: "output", deducted: false });
  }
  return out;
}
