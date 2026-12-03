/**
 * ADEETIE Monitoring & Verification parameters (ADR 0030).
 *
 * The scheme does not yet say how M&V is done. Implementation Guidelines (March 2026),
 * section 18, p. 16: "BEE will issue separate procedures for the M&V process." That
 * procedure is not held. What the guidelines do say is spread over four places:
 *
 *   OG Eligibility (v), p. 2   "projects that achieve a minimum 10% energy savings and
 *                              sustain it during the scheme period"
 *   IG 8.4, p. 10              the 10% is measured "at the boundary conditions of the
 *                              equipment/technologies", sustained during the scheme
 *                              period, and reimbursed quarterly
 *   OG Implementation Process (xi), p. 4
 *                              MRV "on a regular basis to confirm the energy savings and
 *                              its sustainability with respect to the baseline"
 *   IG 15(g), p. 12            M&V by an empanelled auditing agency, report to the PMU
 *
 * This module is the one place the product's M&V parameters are written down. Each
 * carries its status: "guideline" when a document states it, "product_default" when the
 * product chose it and no document does. The set as a whole is PROVISIONAL until BEE's
 * procedure is held and a named reviewer has read the parameters against it.
 *
 * Nothing here is a formula. It does not change how a SEC or a saving is computed.
 *
 * Versioning: change a value, a status or the boundary, and bump MV_CONFIG_VERSION in the
 * same change, with a CHANGELOG entry. The version is printed on the M&V report, so a
 * printed report says which parameters it was produced under.
 *
 * Pure: no imports, so calc, packs, reports and the UI can all depend on it.
 */

export const MV_CONFIG_VERSION = "0.1.0";

/** "provisional" until BEE's M&V procedure is held and reviewed. Never set to final in code alone. */
export const MV_CONFIG_STATUS = "provisional" as const;

export type MvParameterStatus = "guideline" | "product_default";

export interface MvParameter<T> {
  value: T;
  status: MvParameterStatus;
  /** Where the value comes from, or why there is none. */
  source: string;
  /** What a reader needs to know that the value alone does not say. */
  note?: string;
}

export type SavingsBoundary = "plant" | "equipment";

export const MV_CONFIG = {
  version: MV_CONFIG_VERSION,
  status: MV_CONFIG_STATUS,
  /** Why the whole set is provisional. */
  reason:
    "BEE has not issued its M&V procedure (Implementation Guidelines 18, p. 16). These parameters " +
    "are what this product applies. They are not what BEE requires.",
  parameters: {
    minSavingsPct: {
      value: 10,
      status: "guideline",
      source: "OG Eligibility (v), p. 2; IG 8.4, p. 10",
    } satisfies MvParameter<number>,
    savingsBoundary: {
      value: "plant" as SavingsBoundary,
      status: "product_default",
      source: "IG 8.4, p. 10 measures the saving \"at the boundary conditions of the equipment/technologies\".",
      note:
        "The product compares whole-plant specific energy consumption, baseline against post-implementation. " +
        "The guidelines measure at the equipment or technology boundary. A plant-level figure can hide a " +
        "saving or show one the equipment did not make, for example when output or product mix changes.",
    } satisfies MvParameter<SavingsBoundary>,
    minSustainedPeriods: {
      value: 2,
      status: "product_default",
      source:
        "None. OG Eligibility (v) and IG 8.4 say the saving must be sustained \"during the scheme period\" and " +
        "that subvention is reimbursed quarterly. Neither document gives a number of periods.",
      note: "The report shows fewer than this many post-implementation runs as \"measured but not yet demonstrated as sustained\".",
    } satisfies MvParameter<number>,
  },
} as const;

export const MV_MIN_SAVINGS_PCT: number = MV_CONFIG.parameters.minSavingsPct.value;
export const MV_MIN_SUSTAINED_PERIODS: number = MV_CONFIG.parameters.minSustainedPeriods.value;
export const MV_SAVINGS_BOUNDARY: SavingsBoundary = MV_CONFIG.parameters.savingsBoundary.value;

/** Whether the parameters are still provisional. True until the code says otherwise. */
export function mvIsProvisional(): boolean {
  return MV_CONFIG_STATUS === "provisional";
}

/** The parameters whose value no guideline document states. */
export function mvProductDefaults(): string[] {
  return Object.entries(MV_CONFIG.parameters)
    .filter(([, p]) => p.status === "product_default")
    .map(([name]) => name);
}

/** One line for a screen: what is provisional and why. */
export const MV_PROVISIONAL_NOTICE =
  `M&V parameters are provisional (version ${MV_CONFIG_VERSION}). BEE has not issued its M&V ` +
  "procedure, so the 10% test, the plant-level boundary and the sustained-period count are this " +
  "product's reading of the guidelines. A reviewer must confirm them before a result is relied on.";

/** A sentence for a finding that rests on these parameters. */
export const MV_PROVISIONAL_SENTENCE =
  `The M&V parameters behind this test are provisional (version ${MV_CONFIG_VERSION}): BEE has not issued its M&V procedure.`;

/**
 * The paragraph printed on an M&V report. Plain statements, no hedging beyond the facts.
 */
export function mvReportDisclaimer(): string[] {
  const b = MV_CONFIG.parameters.savingsBoundary;
  return [
    `PROVISIONAL M&V PARAMETERS, version ${MV_CONFIG_VERSION}. ${MV_CONFIG.reason}`,
    `Minimum saving: ${MV_MIN_SAVINGS_PCT}% (${MV_CONFIG.parameters.minSavingsPct.source}).`,
    `Boundary: whole plant. ${b.note}`,
    `Sustained: ${MV_MIN_SUSTAINED_PERIODS} post-implementation runs. ${MV_CONFIG.parameters.minSustainedPeriods.source}`,
  ];
}

/**
 * What the report says about sustained performance, from the number of post-implementation
 * runs recorded. This counts runs. It does not test each run against the threshold.
 */
export function sustainedStatement(runsRecorded: number): string {
  if (runsRecorded < MV_MIN_SUSTAINED_PERIODS) {
    return (
      `Fewer than ${MV_MIN_SUSTAINED_PERIODS} post-implementation runs are recorded, so the saving is ` +
      "measured but not yet demonstrated as sustained."
    );
  }
  return (
    `${runsRecorded} post-implementation runs are recorded. Whether each cleared the threshold is not ` +
    "tested here, and the guidelines give no number of periods (see the provisional parameters)."
  );
}
