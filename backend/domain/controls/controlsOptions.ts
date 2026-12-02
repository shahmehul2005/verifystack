/** Client-safe catalogue of data controls to test (no Node imports). See ./controls.ts. */

export interface ControlDef {
  key: string;
  label: string;
  /** What the verifier checks. */
  prompt: string;
  /** Where the requirement comes from. CCTS first; ISO where CCTS is silent (ADR 0029). */
  basis: string;
}

export const CONTROL_CATALOGUE: readonly ControlDef[] = [
  {
    key: "data_flow",
    label: "IT and data flow",
    prompt: "Trace one figure from meter or log through every spreadsheet to the pro forma. Are transfers checked?",
    basis: "CCTS Detailed Procedure 6(10)(i); ISO 14064-3:2006 A.2.5.2 (transformation controls)",
  },
  {
    key: "segregation_of_duties",
    label: "Segregation of duties",
    prompt: "Is the person who records data different from the one who checks and approves it?",
    basis: "CCTS Detailed Procedure 5(20)",
  },
  {
    key: "periodic_reports",
    label: "Quarterly and yearly data reports",
    prompt: "Were the quarterly and yearly reports prepared and reviewed as the monitoring plan says?",
    basis: "CCTS Detailed Procedure 5(20)",
  },
  {
    key: "mp_implementation",
    label: "Monitoring plan implemented",
    prompt: "Does practice match the approved monitoring plan version: meters, methods, frequencies?",
    basis: "CCTS Detailed Procedure 6(10)",
  },
  {
    key: "meter_calibration",
    label: "Meter calibration and maintenance",
    prompt: "Are the monitoring plan's meters calibrated on schedule, with certificates?",
    basis: "CCTS Detailed Procedure 5(6) monitoring plan contents; ISO 14064-3:2006 A.2.6.1 h",
  },
  {
    key: "fuel_sampling",
    label: "Fuel and material sampling",
    prompt: "Are samples taken at the frequency and point the procedure sets (as-fired, auto-sampler)?",
    basis: "CCTS Detailed Procedure 5(13)",
  },
  {
    key: "lab_competence",
    label: "Laboratory competence",
    prompt: "Is the internal lab NABL accredited or on its way; are external checks monthly and within tolerance?",
    basis: "CCTS Detailed Procedure 5(14), 5(15), 6(10)",
  },
  {
    key: "input_checks",
    label: "Input checks",
    prompt: "Missing-data and reasonableness checks when figures are entered; how are gaps filled?",
    basis: "CCTS Detailed Procedure 6(10) data gaps; ISO 14064-3:2006 A.2.5.2 (input controls)",
  },
  {
    key: "output_checks",
    label: "Output and reconciliation checks",
    prompt: "Is the reported total reconciled with its inputs before it leaves the plant?",
    basis: "ISO 14064-3:2006 A.2.5.2 (output controls)",
  },
  {
    key: "records_access",
    label: "Records, access and retention",
    prompt: "Who can change the source records; are earlier versions kept?",
    basis: "ISO 14064-3:2006 A.2.5.1.2 k-n",
  },
];

export const CONTROL_METHODS = ["inquiry", "walkthrough", "inspection", "reperformance"] as const;
export type ControlMethod = (typeof CONTROL_METHODS)[number];
export const CONTROL_RESULTS = ["effective", "deviation", "not_applicable"] as const;
export type ControlResult = (typeof CONTROL_RESULTS)[number];

export const CONTROL_METHOD_LABEL: Record<ControlMethod, string> = {
  inquiry: "Inquiry",
  walkthrough: "Walkthrough",
  inspection: "Inspection of records",
  reperformance: "Re-performance",
};

export const CONTROL_RESULT_LABEL: Record<ControlResult, string> = {
  effective: "Operates as described",
  deviation: "Deviation",
  not_applicable: "Not applicable",
};

export const SAMPLE_TEST_TYPES = ["vouching", "retracing", "recomputation", "confirmation", "observation", "inquiry"] as const;
export type SampleTestType = (typeof SAMPLE_TEST_TYPES)[number];
export const SAMPLE_RESULTS = ["agrees", "differs", "not_found"] as const;
export type SampleResult = (typeof SAMPLE_RESULTS)[number];

/** ISO 14064-3:2006 A.2.6.2.2 names the first four; observation and inquiry are A.2.6.2.1 evidence types. */
export const SAMPLE_TEST_LABEL: Record<SampleTestType, string> = {
  vouching: "Vouching (reported figure to source)",
  retracing: "Retracing (source to reported, for omissions)",
  recomputation: "Recomputation",
  confirmation: "Third-party confirmation",
  observation: "Observation",
  inquiry: "Inquiry",
};

export const SAMPLE_RESULT_LABEL: Record<SampleResult, string> = {
  agrees: "Agrees",
  differs: "Differs",
  not_found: "Not found in the source",
};
