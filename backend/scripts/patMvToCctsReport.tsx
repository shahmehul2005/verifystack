/**
 * Turn a PAT M&V audit of a cement plant into a CCTS-format verification report.
 *
 *   npx tsx --conditions=react-server --tsconfig backend/tsconfig.json \
 *     backend/scripts/patMvToCctsReport.tsx <cells.json> <narrative.json> <out.pdf>
 *
 * cells.json comes from scripts/docx-table-cells.py: each figure with its Word table, cell,
 * printed text and the label check that located it. narrative.json holds the verifier's draft
 * text (findings, sections) and the reference figures with their sources.
 *
 * Every number on the report is computed here, by the calculation engine or by the arithmetic in
 * this file, from those cells. Nothing is typed into the PDF. Runs are draft mode: the factors
 * are unverified, and the report says so on every page.
 *
 * The real plant data and the output stay in pdfs/, which git ignores.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import { assessRunReadiness, executeRun, type PersistedRun, type ProvenancedFact } from "../domain/calc/run";
import { loadPack } from "../domain/packs";
import { buildFactorSet, getFactor, CCTS_MATERIALITY_PCT } from "../domain/factors";
import { CctsVerificationReportPdf } from "../domain/reports/CctsVerificationReport";
import type { CctsReportFinding, CctsReportModel, CctsReportSection } from "../domain/reports/ccts/model";

interface Cell {
  id: string;
  field_path: string;
  value: number;
  unit: string;
  printed: string;
  scale: number;
  documentSha256: string;
  table: number;
  caption: string;
  section: string;
  cellRef: string;
  rowLabel: string;
  columnHeader: string;
  role: "main" | "memo" | "alt";
}

interface NarrativeFinding extends Omit<CctsReportFinding, "magnitudeT" | "magnitudeBasis"> {
  /** Names a computed magnitude below; the number itself is never written in the narrative. */
  magnitude?: string;
}

interface Narrative {
  banner: string;
  title: string;
  subtitle: string;
  entity: CctsReportModel["entity"];
  verifier: CctsReportModel["verifier"];
  period: string;
  preparedOn: string;
  complianceYear: string;
  reference: { baselineGei: number; targetFy2526: number; targetFy2627: number; baselineOutput: number; source: string };
  opinion: { heading: string; text: string };
  sectionsBefore: CctsReportSection[];
  sectionsAfter: CctsReportSection[];
  findings: NarrativeFinding[];
  formB: CctsReportModel["formB"];
  sources: string[];
}

const [cellsPath, narrativePath, outPath] = process.argv.slice(2);
if (!cellsPath || !narrativePath || !outPath) {
  console.error("Usage: patMvToCctsReport.tsx <cells.json> <narrative.json> <out.pdf>");
  process.exit(2);
}

const cellsDoc = JSON.parse(readFileSync(cellsPath, "utf8")) as { sha256: string; facts: Cell[] };
const narrative = JSON.parse(readFileSync(narrativePath, "utf8")) as Narrative;
const cells = cellsDoc.facts;
const cell = (id: string): Cell => {
  const c = cells.find((x) => x.id === id);
  if (!c) throw new Error(`No transcribed cell "${id}"`);
  return c;
};

/** A transcribed Word table cell as a fact. The table number stands in for the sheet. */
function toFact(c: Cell, overrides: Partial<ProvenancedFact> = {}): ProvenancedFact {
  return {
    id: c.id,
    field_path: c.field_path,
    value_json: c.value,
    unit: c.unit,
    document_id: `sha256:${c.documentSha256}`,
    provenance_type: "spreadsheet_cell",
    provenance: {
      sheet: `Word table ${c.table} (${c.caption}${c.section ? `, ${c.section}` : ""})`,
      cellRef: c.cellRef,
      value: c.printed,
      label: `${c.rowLabel} / ${c.columnHeader}${c.scale !== 1 ? ` (printed ${c.printed} x ${c.scale})` : ""}`,
    },
    ...overrides,
  };
}

const factors = buildFactorSet("verifystack-factors-0.3.0");
const pack = loadPack("CCTS-CEMENT-v1");
const runBase = {
  engagementId: "pat-mv-transformation",
  organizationId: "local",
  packId: pack.pack_id,
  packVersion: pack.version,
  complianceYear: narrative.complianceYear,
  draftMode: true,
  factorSet: factors,
} as const;

const mainFacts = cells.filter((c) => c.role === "main").map((c) => toFact(c));

// 1. As reported: what the PAT report supplies. No calcination figure exists, so the run is blocked.
const readiness = assessRunReadiness(pack, mainFacts, { draftMode: true, complianceYear: narrative.complianceYear });

// 2. Indicative: calcination estimated from clinker x the register's clinker factor. The factor is
//    unverified and is not the CCTS method (CaO/MgO in clinker, sector MRV guidelines); the figure
//    exists only so the other streams and the inconsistencies can be sized.
const clinker = cell("clinker");
const clinkerFactor = getFactor(factors, "ef_clinker_calcination", "TO-VERIFY");
const calcinationT = clinker.value * clinkerFactor.value;
const calcinationFact = toFact(clinker, {
  id: "indicative-calcination",
  field_path: "process.calcinationEmissions",
  value_json: calcinationT,
  unit: "tCO2e",
  provenance: {
    sheet: `Word table ${clinker.table} (${clinker.caption})`,
    cellRef: clinker.cellRef,
    value: clinker.printed,
    label: `INDICATIVE: clinker ${clinker.printed} t x ${clinkerFactor.value} tCO2/t (${clinkerFactor.id}, ${clinkerFactor.vintage}, unverified)`,
  },
});
const indicativeFacts = [...mainFacts, calcinationFact];

function runWith(facts: ProvenancedFact[], previous: string | null = null): PersistedRun {
  return executeRun({ ...runBase, facts, previousRunHash: previous });
}
/** The indicative fact set with the paths in `alt` taken from another table instead. */
function variant(altIds: string[], extra: ProvenancedFact[] = []): ProvenancedFact[] {
  const alts = altIds.map((id) => toFact(cell(id)));
  const replaced = new Set(alts.map((f) => f.field_path));
  return [...indicativeFacts.filter((f) => !replaced.has(f.field_path)), ...alts, ...extra];
}

const indicative = runWith(indicativeFacts);
const totalT = indicative.result.totalEmissions.value / 1000;
const delta = (r: PersistedRun) => Math.abs(r.result.totalEmissions.value / 1000 - totalT);

const v = {
  importedCoal: runWith(variant(["alt-icoal-q", "alt-icoal-cv"]), indicative.chainHash),
  petcoke: runWith(variant(["alt-pet-q", "alt-pet-cv"]), indicative.chainHash),
  grid111: runWith(variant(["alt-grid"]), indicative.chainHash),
  grid137: runWith(variant(["alt-grid-137"]), indicative.chainHash),
  export: runWith(variant(["alt-export"]), indicative.chainHash),
};
// Colony: if the colony is fed from purchased grid power, that share is outside the boundary
// (Detailed Procedure 4.4(3)(v)).
const grid = cell("grid");
const colony = cell("colony");
const colonyRun = runWith(
  [...indicativeFacts.filter((f) => f.field_path !== "activeEnergy"), toFact(grid, { value_json: grid.value - colony.value })],
  indicative.chainHash
);

const magnitudes: Record<string, { t: number; basis: string }> = {
  importedCoal: {
    t: delta(v.importedCoal),
    basis: `Indicative run with Table 11.1 (Word table 27, C9 and E9) in place of Table 5.3: total ${fmt(v.importedCoal.result.totalEmissions.value / 1000)} t against ${fmt(totalT)} t.`,
  },
  petcoke: {
    t: delta(v.petcoke),
    basis: `Indicative run adding Table 11.1 petcoke (Word table 27, C11 and E11) at the register's petcoke factor: total ${fmt(v.petcoke.result.totalEmissions.value / 1000)} t.`,
  },
  grid: {
    t: Math.max(delta(v.grid111), delta(v.grid137)),
    basis: `Indicative runs with Table 11.1 (7.107 lakh kWh, total ${fmt(v.grid111.result.totalEmissions.value / 1000)} t) and Table 13.7 (0.28 lakh kWh, total ${fmt(v.grid137.result.totalEmissions.value / 1000)} t) in place of Table 6.3; the larger difference is shown.`,
  },
  export: {
    t: delta(v.export),
    basis: `Indicative run deducting 0.909 lakh kWh (Table 11.1, Word table 27, C20) at the grid factor: total ${fmt(v.export.result.totalEmissions.value / 1000)} t.`,
  },
  colony: {
    t: delta(colonyRun),
    basis: `Indicative run with the colony supply (Table 6.3, ${colony.printed} lakh kWh) taken out of purchased grid power: total ${fmt(colonyRun.result.totalEmissions.value / 1000)} t.`,
  },
};

// Equivalent product, recomputed from the parts Table 5.2 prints.
const eqParts = cell("opc-eq").value + cell("ppc-eq").value + cell("clk-exp-eq").value;
const eqReported = cell("prod-eq").value;
const ppcEqFromCf = (cell("ppc").value * cell("cf-ppc").value) / cell("cf-opc").value;
const geiAtParts = indicative.result.totalEmissions.value / 1000 / eqParts;

function fmt(n: number, dp = 1): string {
  return n.toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

const computed: Record<string, string> = {
  eqParts: fmt(eqParts, 0),
  eqReported: fmt(eqReported, 0),
  eqGap: fmt(eqReported - eqParts, 0),
  ppcEqFromCf: fmt(ppcEqFromCf, 0),
  geiAtParts: geiAtParts.toFixed(4),
  calcinationT: fmt(calcinationT, 0),
  calcinationShare: ((calcinationT / totalT) * 100).toFixed(0),
};
const fillComputed = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => computed[k] ?? `{${k}}`);

const findings: CctsReportFinding[] = narrative.findings.map((f) => {
  const m = f.magnitude ? magnitudes[f.magnitude] : undefined;
  if (f.magnitude && !m) throw new Error(`Finding ${f.id} names unknown magnitude "${f.magnitude}"`);
  return {
    id: f.id,
    kind: f.kind,
    title: f.title,
    detail: fillComputed(f.detail),
    clause: f.clause,
    requiredResponse: f.requiredResponse,
    status: f.status,
    ...(m ? { magnitudeT: m.t, magnitudeBasis: m.basis } : {}),
  };
});

const quantifiedT = findings.filter((f) => f.kind === "misstatement").reduce((a, f) => a + (f.magnitudeT ?? 0), 0);
const thresholdT = (totalT * CCTS_MATERIALITY_PCT) / 100;
const gei = indicative.result.gei;
const ref = narrative.reference;
const illustrativeCcc = (ref.targetFy2526 - gei) * indicative.result.production.value;
const energyOnlyT = totalT - calcinationT;

const streamRows = indicative.result.streams.map((st) => {
  const f = st.factorsUsed[0];
  return {
    cells: [
      st.label,
      st.deducted ? "Deducted" : st.scope === 1 ? "Direct" : "Indirect",
      f ? `${f.value} ${f.unit} (${f.id}, ${f.vintage})${f.verified ? "" : ", unverified"}` : "Supplied as tCO2e",
      f && st.scope === 1 && !st.deducted ? "Type I (default)" : st.scope === 2 ? "CEA average" : "-",
      fmt(st.emissions.value / 1000, 1),
      `${((st.emissions.value / 1000 / totalT) * 100).toFixed(1)}%`,
    ],
  };
});

const transcription = cells.map((c) => ({
  cells: [
    c.id,
    c.role === "main" ? "Run input" : c.role === "alt" ? "Conflicting table" : "Memo",
    `${c.caption}${c.section ? ` / ${c.section}` : ""}`,
    `T${c.table}!${c.cellRef}`,
    `${c.rowLabel} / ${c.columnHeader}`,
    c.printed,
    `${fmt(c.value, Number.isInteger(c.value) ? 0 : Math.abs(c.value) < 10 ? 4 : 3)} ${c.unit}`,
  ],
}));

const sections: CctsReportSection[] = [
  ...narrative.sectionsBefore.map((s) => ({ ...s, paragraphs: s.paragraphs?.map(fillComputed), bullets: s.bullets?.map(fillComputed) })),
  {
    heading: "Production and equivalent product (Detailed Procedure 4.4(4), Annexure II)",
    paragraphs: [
      `The denominator is total equivalent cement as the PAT Rules 2012 define it, which the published procedure keeps (4.4(4)). Table 5.2 reports ${computed.eqReported} t. Its own parts (OPC equivalent, PPC equivalent, exported clinker equivalent) add to ${computed.eqParts} t, a gap of ${computed.eqGap} t. Recomputing PPC equivalent from Table 6.2 (PPC x CF PPC / CF OPC) gives ${computed.ppcEqFromCf} t against 160,000 t printed. See finding MS-6.`,
      `Clinker produced: ${fmt(clinker.value, 3)} t (Table 6.2). It is the activity for calcination, which the report does not quantify.`,
    ],
  },
  {
    heading: "Emissions by source stream (indicative run)",
    paragraphs: [
      `The run as reported cannot proceed: ${readiness.blockers.join(" ")} The figures below are from an indicative run that adds calcination at ${clinkerFactor.value} tCO2/t clinker (${computed.calcinationT} t, ${computed.calcinationShare}% of the total). That factor is the register's unverified IPCC default; the CCTS method needs clinker CaO and MgO analysis.`,
      `Energy and indirect emissions without calcination: ${fmt(energyOnlyT)} tCO2e. With the indicative calcination: ${fmt(totalT)} tCO2e over ${fmt(indicative.result.production.value, 0)} t equivalent cement.`,
    ],
    tables: [
      {
        columns: ["Source stream", "Treatment", "Emission factor", "Factor type", "tCO2e", "Share"],
        widths: [2.6, 1, 3.4, 1.3, 1.1, 0.8],
        rows: streamRows,
        note: "Calorific values are GCV as printed; the engine applies the 0.95 (solid, liquid) default to reach NCV (5(9)(iii)). Derivations are in Annex B.",
      },
    ],
  },
  {
    heading: "Comparison with the notified targets",
    tables: [
      {
        columns: ["Item", "Value", "Basis"],
        widths: [3, 1.5, 5],
        rows: [
          { cells: ["Baseline GEI, FY2023-24", ref.baselineGei.toFixed(4), ref.source] },
          { cells: ["Target GEI, FY2025-26", ref.targetFy2526.toFixed(4), ref.source] },
          { cells: ["Target GEI, FY2026-27", ref.targetFy2627.toFixed(4), ref.source] },
          { cells: ["Indicative GEI from FY2024-25 data", gei.toFixed(4), "Indicative run, Annex B. Not a verified figure."] },
          { cells: ["Indicative GEI on the recomputed equivalent product", computed.geiAtParts, "Same emissions over the sum of Table 5.2's parts"] },
          {
            cells: [
              "Illustrative CCC if FY2025-26 matched these figures",
              fmt(illustrativeCcc, 0),
              "(target 2025-26 - indicative GEI) x output (GEI Target Rules 2025, rule 6). FY2024-25 is not a compliance year; no certificate arises from it.",
            ],
          },
        ],
        note: "The comparison is for orientation. The indicative GEI rests on an unverified calcination factor and on Type I factors; the baseline was set on verified FY2023-24 data by BEE's technical committee.",
      },
    ],
  },
  ...narrative.sectionsAfter.map((s) => ({ ...s, paragraphs: s.paragraphs?.map(fillComputed), bullets: s.bullets?.map(fillComputed) })),
  {
    heading: "Source data transcribed from the PAT report",
    paragraphs: [
      `Each value was read by code from the Word file (SHA-256 ${cellsDoc.sha256.slice(0, 16)}...) by table and cell; a row whose label did not match the expected text would have stopped the transcription. T7!D27 means body table 7 (0-based, in document order), column D, row 27. Lakh figures are multiplied out as shown.`,
    ],
    tables: [
      {
        columns: ["Id", "Use", "Table", "Cell", "Row / column", "Printed", "Value used"],
        widths: [1.2, 1.1, 2.6, 0.9, 3.4, 0.9, 1.5],
        rows: transcription,
      },
    ],
  },
];

const model: CctsReportModel = {
  banner: narrative.banner,
  title: narrative.title,
  subtitle: narrative.subtitle,
  entity: narrative.entity,
  verifier: narrative.verifier,
  period: narrative.period,
  preparedOn: narrative.preparedOn,
  summary: [
    { label: "Opinion", value: "None issued", source: "Scope limited (6(16)(v)); material inconsistencies unresolved" },
    { label: "Emissions, energy and indirect", value: `${fmt(energyOnlyT)} t`, source: "Indicative run, Annex B" },
    { label: "Calcination (indicative)", value: `${computed.calcinationT} t`, source: `Clinker x ${clinkerFactor.value} t/t, unverified; CCTS method not applied` },
    { label: "Total (indicative)", value: `${fmt(totalT)} t`, source: "Direct + indirect - deductions" },
    { label: "Equivalent cement", value: `${fmt(indicative.result.production.value, 0)} t`, source: `Table 5.2 (T7!D27), ${cell("prod-eq").printed} lakh t` },
    { label: "GEI (indicative)", value: gei.toFixed(4), source: "tCO2e per tonne equivalent cement" },
    { label: "Baseline GEI FY2023-24 / target FY2025-26", value: `${ref.baselineGei} / ${ref.targetFy2526}`, source: ref.source },
    { label: "Quantified potential misstatements", value: `${fmt(quantifiedT)} t`, source: `Against a 2% threshold of ${fmt(thresholdT)} t` },
  ],
  opinion: narrative.opinion,
  sections,
  findings,
  materiality: {
    totalReportedT: totalT,
    thresholdPct: CCTS_MATERIALITY_PCT,
    thresholdT,
    quantifiedT,
    exceeded: quantifiedT > thresholdT,
    note:
      "The entity reported no CCTS emissions total, so the threshold is set on the indicative total. Each magnitude is the change in that total if the conflicting table were correct; the sum is of absolute values and is a screening figure, not a corrected total. Scope limitations and non-conformities are not in the sum.",
  },
  formB: narrative.formB,
  run: [
    {
      title: "Run 1, indicative: PAT report figures plus calcination at the register's clinker factor",
      engineVersion: indicative.engineVersion,
      packId: indicative.packId,
      packVersion: indicative.packVersion,
      factorSetVersion: indicative.factorSetVersion,
      inputHash: indicative.inputHash,
      chainHash: indicative.chainHash,
      result: indicative.result,
      blockers: [`Run as reported (no calcination) is blocked: ${readiness.blockers.join(" ")}`],
    },
  ],
  sources: narrative.sources,
};

if (process.env.REPORT_MODEL_JSON) writeFileSync(process.env.REPORT_MODEL_JSON, JSON.stringify(model, null, 2));
const element = createElement(CctsVerificationReportPdf, { model }) as unknown as ReactElement<DocumentProps>;
const buffer = await renderToBuffer(element);
writeFileSync(outPath, buffer);
console.log(
  JSON.stringify(
    {
      out: outPath,
      bytes: buffer.length,
      blockers: readiness.blockers,
      totalT: Math.round(totalT),
      energyOnlyT: Math.round(energyOnlyT),
      gei,
      quantifiedT: Math.round(quantifiedT),
      thresholdT: Math.round(thresholdT),
      magnitudes: Object.fromEntries(Object.entries(magnitudes).map(([k, m]) => [k, Math.round(m.t)])),
      eqParts,
      ppcEqFromCf: Math.round(ppcEqFromCf),
      warnings: [...new Set(indicative.result.warnings)],
    },
    null,
    2
  )
);
