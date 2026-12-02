/**
 * The content of a CCTS verification report, laid out on the published Detailed Procedure
 * (53 pages, v1.0 July 2024) Section 6(16) and the Form B items of Annexure VII.
 *
 * The model holds no arithmetic. Every number on it comes from a calculation run, from a fact,
 * or from a sum the caller computed in code. Prose fields are drafts until a verifier accepts them.
 */
import type { CalcResult } from "../../calc/engine";

/** Published 6(13)-(16): what a verification finding can be. */
export type CctsFindingKind = "misstatement" | "non_conformity" | "scope_limitation" | "observation";

export const FINDING_KIND_LABEL: Record<CctsFindingKind, string> = {
  misstatement: "Misstatement",
  non_conformity: "Non-conformity",
  scope_limitation: "Scope limitation",
  observation: "Observation",
};

export interface CctsReportFinding {
  id: string;
  kind: CctsFindingKind;
  title: string;
  /** What was observed, with the source locations. */
  detail: string;
  /** Clause in the published procedure, or "none" for an observation with no clause. */
  clause: string;
  /** tCO2e, computed in code. Only quantified misstatements count towards materiality. */
  magnitudeT?: number;
  /** How the magnitude was computed, in words a reviewer can re-perform. */
  magnitudeBasis?: string;
  requiredResponse: string;
  status: "open" | "resolved" | "accepted_with_explanation";
}

export interface CctsReportRow {
  cells: string[];
}

export interface CctsReportTable {
  title?: string;
  columns: string[];
  rows: CctsReportRow[];
  /** Relative column widths; defaults to equal. */
  widths?: number[];
  note?: string;
}

export interface CctsReportSection {
  heading: string;
  paragraphs?: string[];
  tables?: CctsReportTable[];
  bullets?: string[];
}

export interface CctsReportModel {
  /** Shown on every page. Required: a report is a draft until signed. */
  banner: string;
  title: string;
  subtitle: string;
  entity: {
    name: string;
    address: string;
    registrationNo: string;
    sector: string;
    subSector: string;
  };
  verifier: { name: string; registration: string };
  period: string;
  preparedOn: string;
  /** Headline figures, each with its source. */
  summary: { label: string; value: string; source: string }[];
  opinion: { heading: string; text: string };
  sections: CctsReportSection[];
  findings: CctsReportFinding[];
  materiality: {
    totalReportedT: number;
    thresholdPct: number;
    thresholdT: number;
    quantifiedT: number;
    exceeded: boolean;
    note: string;
  };
  formB: { items: { letter: string; text: string; status: string }[]; signatory: string };
  run: {
    title: string;
    engineVersion: string;
    packId: string;
    packVersion: string;
    factorSetVersion: string;
    inputHash: string;
    chainHash: string;
    result: CalcResult;
    blockers?: string[];
  }[];
  sources: string[];
}
