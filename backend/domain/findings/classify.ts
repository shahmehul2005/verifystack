/**
 * One classification for every finding, whichever part of the product raised it
 * (ISO 14064-3:2019 5.4.1 and 6.3.1; CCTS Detailed Procedure 6(13)-(16)).
 *
 * Reconciliation rules (`MB001`...), desk review checks (`DESK-<check>`) and ADEETIE rules all write
 * to the same `findings` table with their own severities. Severity says whether a finding holds
 * sign-off; it does not say what kind of problem it is. The opinion needs the kind:
 *
 *   misstatement      a quantified error in the reported emissions or output
 *   non_conformity    a breach of the criteria or the monitoring plan, sized or not
 *   scope_limitation  evidence was not provided or cannot be obtained
 *   observation       noted, no effect on the opinion
 *
 * and how it is communicated: CL (clarification request), CAR (corrective action request),
 * FAR (forward action request, for the next period). CL/CAR/FAR are ISO 14064-3 programme
 * practice; the CCTS procedure names only the three kinds.
 *
 * Each rule has a default here. A verifier may override any of it on the finding, and the override
 * wins. This module computes nothing about materiality; it only says what each finding is.
 */

export const FINDING_KINDS = ["misstatement", "non_conformity", "scope_limitation", "observation"] as const;
export const REQUEST_TYPES = ["CL", "CAR", "FAR"] as const;
/** Which part of the statement a misstatement affects. `output` moves the intensity, not the emissions. */
export const EMISSION_CATEGORIES = ["direct", "indirect", "output", "none"] as const;

export type FindingKind = (typeof FINDING_KINDS)[number];
export type RequestType = (typeof REQUEST_TYPES)[number];
export type EmissionCategory = (typeof EMISSION_CATEGORIES)[number];

export const FINDING_KIND_LABEL: Record<FindingKind, string> = {
  misstatement: "Misstatement",
  non_conformity: "Non-conformity",
  scope_limitation: "Scope limitation",
  observation: "Observation",
};

export const REQUEST_TYPE_LABEL: Record<RequestType, string> = {
  CL: "Clarification request",
  CAR: "Corrective action request",
  FAR: "Forward action request",
};

export const EMISSION_CATEGORY_LABEL: Record<EmissionCategory, string> = {
  direct: "Direct emissions",
  indirect: "Indirect emissions",
  output: "Equivalent output",
  none: "None",
};

export interface Classification {
  kind: FindingKind;
  requestType: RequestType;
  category: EmissionCategory;
}

const MS_DIRECT: Classification = { kind: "misstatement", requestType: "CAR", category: "direct" };
const MS_INDIRECT: Classification = { kind: "misstatement", requestType: "CAR", category: "indirect" };
const MS_OUTPUT: Classification = { kind: "misstatement", requestType: "CAR", category: "output" };
const NC: Classification = { kind: "non_conformity", requestType: "CAR", category: "none" };
const SL: Classification = { kind: "scope_limitation", requestType: "CL", category: "none" };
const OB: Classification = { kind: "observation", requestType: "CL", category: "none" };

/** Reconciliation rules (`backend/domain/rules`). */
const BY_RULE: Record<string, Classification> = {
  MB001: MS_DIRECT, // fuel stock balance does not reconcile with consumption
  CV001: NC, // GCV used where NCV is required
  CV002: { ...MS_DIRECT, requestType: "CL" }, // implausible calorific value, likely a unit error
  LB001: NC, // lab accreditation
  TS001: SL, // months missing from a series
  EF001: { ...NC, category: "indirect" }, // grid factor vintage
  SM001: NC, // sampling frequency
  MT001: OB, // itself an aggregate, superseded by the materiality assessment
};

/** Desk review checks (`backend/domain/deskreview`), raised as `DESK-<check>`. */
const BY_DESK_CHECK: Record<string, Classification> = {
  cov_clinker: SL,
  cov_coal: SL,
  cov_cpp: SL,
  cov_grid: SL,
  coverage_clinker: SL,
  coverage_coal: SL,
  coverage_cpp: SL,
  coverage_grid: SL,
  source_profile: SL,
  production_days: { ...MS_OUTPUT, requestType: "CL" },
  materiality_aggregate: OB,
  petcoke: MS_DIRECT,
  petcoke_cell: MS_DIRECT,
  coal_stock_balance: MS_DIRECT,
  coal_weighfeeder: MS_DIRECT,
  sheet2_coal_tie: MS_DIRECT,
  sheet2_fuel_oil_tie: MS_DIRECT,
  form1_direct: MS_DIRECT,
  workbook_vs_engine: MS_DIRECT,
  gcv_nabl_corroboration: MS_DIRECT,
  gcv_basis_nabl: MS_DIRECT,
  gcv_digit_screen: { ...MS_DIRECT, requestType: "CL" },
  evidence_nabl_gcv: { ...MS_DIRECT, requestType: "CL" },
  calcination_stoich: MS_DIRECT,
  weighbridge_slip: { ...MS_DIRECT, requestType: "CL" },
  sheet2_grid_tie: MS_INDIRECT,
  form1_indirect: MS_INDIRECT,
  sheet2_export: { ...MS_DIRECT, category: "direct" },
  form1_eq_product: MS_OUTPUT,
  dpr_scada: MS_OUTPUT,
  clinker_mass_balance: MS_OUTPUT,
  clinker_factor_range: MS_OUTPUT,
  cpp_report: MS_DIRECT,
  gcv_samples: NC,
  gcv_ncv_used: NC,
  formula_integrity: NC,
  evidence_period: NC,
  renewable_claim: { ...NC, category: "indirect" },
  engine_coverage: SL,
};

/** The default for a rule id. Anything unknown is an observation until a person classifies it. */
export function defaultClassification(ruleId: string): Classification {
  if (ruleId.startsWith("DESK-")) {
    const check = ruleId.slice("DESK-".length);
    if (BY_DESK_CHECK[check]) return BY_DESK_CHECK[check]!;
    if (/^scada_/.test(check)) return MS_OUTPUT;
    if (/^cov(erage)?_/.test(check)) return SL;
    return OB;
  }
  if (BY_RULE[ruleId]) return BY_RULE[ruleId]!;
  if (ruleId.startsWith("AD-ELG")) return NC;
  if (ruleId.startsWith("AD-TS")) return SL;
  return OB;
}

/** The finding columns this module reads. Overrides are null until a verifier sets them. */
export interface ClassifiableFinding {
  id: string;
  rule_id: string;
  title: string;
  severity: "block" | "warn" | "info";
  state: string;
  magnitude: unknown;
  finding_kind?: string | null;
  request_type?: string | null;
  emission_category?: string | null;
  /** Signed tCO2e: reported minus the verifier's best estimate. Positive overstates the statement. */
  magnitude_tco2e?: number | null;
  corrected?: boolean | null;
}

export interface ClassifiedFinding extends Classification {
  id: string;
  ruleId: string;
  title: string;
  severity: "block" | "warn" | "info";
  state: string;
  /** tCO2e when the size is in emissions units; null otherwise (a tonne of coal is not a tCO2e). */
  magnitudeT: number | null;
  /** True when the magnitude has a direction the verifier set. Unsigned magnitudes never offset. */
  signed: boolean;
  corrected: boolean;
  /**
   * Still affects the opinion. Rejected and closed findings do not (closing follows a verified
   * response), nor does a misstatement the entity has corrected in its statement. A finding left
   * open as "unresolved, immaterial" in the desk review stays open, so it still aggregates.
   */
  open: boolean;
  source: "default" | "verifier";
}

function isOneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === "string" && (list as readonly string[]).includes(v);
}

/** A magnitude stored as `{value, unit}` in tCO2e, or null when it is in another unit. */
export function emissionsMagnitudeT(m: unknown): number | null {
  if (!m || typeof m !== "object") return null;
  const { value, unit } = m as { value?: unknown; unit?: unknown };
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (unit === "tCO2e" || unit === "tCO2") return Math.abs(value);
  if (unit === "kgCO2e" || unit === "kgCO2") return Math.abs(value) / 1000;
  return null;
}

export function classifyFinding(f: ClassifiableFinding): ClassifiedFinding {
  const d = defaultClassification(f.rule_id);
  const kind = isOneOf(FINDING_KINDS, f.finding_kind) ? f.finding_kind : d.kind;
  const requestType = isOneOf(REQUEST_TYPES, f.request_type) ? f.request_type : d.requestType;
  const category = isOneOf(EMISSION_CATEGORIES, f.emission_category) ? f.emission_category : d.category;
  const overridden =
    kind !== d.kind ||
    requestType !== d.requestType ||
    category !== d.category ||
    typeof f.magnitude_tco2e === "number" ||
    Boolean(f.corrected);
  const signed = typeof f.magnitude_tco2e === "number" && Number.isFinite(f.magnitude_tco2e);
  const magnitudeT = signed ? (f.magnitude_tco2e as number) : emissionsMagnitudeT(f.magnitude);
  const corrected = Boolean(f.corrected);
  return {
    id: f.id,
    ruleId: f.rule_id,
    title: f.title,
    severity: f.severity,
    state: f.state,
    kind,
    requestType,
    category,
    magnitudeT,
    signed,
    corrected,
    open: f.state !== "rejected" && f.state !== "closed" && !corrected,
    source: overridden ? "verifier" : "default",
  };
}
