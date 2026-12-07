/**
 * The calendar desk review as a lead schedule, so the sealed binder holds what the
 * Desk review page shows: per stream, the 12-month roll-up of the evidence against the
 * pro forma's annual figure, and per fuel, the stock balance. Every source reading is
 * listed with its document, page or cell, and review state.
 *
 * Bands repeat the page: a roll-up within 5% of the pro forma agrees (1% to 5% is
 * advisory on the page); the stock balance uses MB001's bands. They are product
 * defaults recorded in the regulatory register, not figures from the procedure.
 */
import type { DeskSourceRef } from "../deskreview/engine";
import type { LeadRow, LeadSchedule, LeadStatus } from "../deskreview/leadSchedule";
import { CATEGORY_METADATA } from "./streams";
import { STOCK_ADVISORY_PCT, STOCK_RECONCILED_PCT, type FuelStockBalance } from "./stockBalance";
import type { CalendarGridData, CalendarReading, MonthCell, SourceType, StreamCalendarRow } from "./types";

/** The roll-up may differ from the pro forma by this much and still agree (the page's inquiry line). */
export const CALENDAR_INQUIRY_PCT = 5;

const LAYER_TAG: Record<SourceType, string> = { sourcing: "S", corroboration: "C", proforma: "P" };

const CLAUSE = {
  ref: "BEE CCTS Detailed Procedure 6: verification of reported data against evidence",
  verified: false,
  specific: false,
};

const round = (n: number, places = 6) => Math.round(n * 10 ** places) / 10 ** places;

/** Where a reading came from, as the binder prints it. */
export function readingLocation(r: CalendarReading): string | null {
  const sheet = r.provenanceBbox?.sheet ?? r.meta?.locator?.sheet;
  const cell = r.provenanceBbox?.cellRef ?? r.meta?.locator?.cellRef;
  if (sheet || cell) return [sheet, cell].filter(Boolean).join("!");
  return r.provenancePage ? `p. ${r.provenancePage}` : null;
}

function hasRegion(r: CalendarReading): r is CalendarReading & { provenanceBbox: { x: number; y: number; width: number; height: number } } {
  const b = r.provenanceBbox;
  return Boolean(b && [b.x, b.y, b.width, b.height].every((v) => typeof v === "number" && Number.isFinite(v)) && (b.width ?? 0) > 0);
}

function sourceFrom(row: StreamCalendarRow, periodLabel: string, r: CalendarReading, cell?: MonthCell): DeskSourceRef {
  const tag = `${LAYER_TAG[r.sourceType]}, ${r.state}`;
  // A month built from several daily readings has no single document; cite the rows behind it.
  if (r.id.startsWith("rollup-") && cell) {
    const parts = (cell.allReadings ?? []).filter((x) => x.sourceType === r.sourceType);
    const docs = [...new Set(parts.map((x) => x.documentId).filter((x): x is string => Boolean(x)))];
    return {
      key: `${row.stream.key}.${cell.monthKey}.${r.sourceType}`,
      label: `${row.stream.label}, ${periodLabel} [${tag}]`,
      value: r.standardValue,
      unit: r.standardUnit,
      documentId: docs.length === 1 ? docs[0]! : null,
      filename: docs.length === 1 ? (parts.find((x) => x.documentId === docs[0])?.documentName ?? null) : `${docs.length} documents`,
      location: `${parts.length} daily rows`,
      kind: "workbook",
      sourceText: r.provenanceSourceText ?? undefined,
    };
  }
  const location = readingLocation(r);
  const fromSheet = Boolean(r.provenanceBbox?.sheet ?? r.meta?.locator?.sheet ?? r.meta?.locator?.cellRef);
  return {
    key: `${row.stream.key}.${r.monthKey}.${r.sourceType}`,
    label: `${row.stream.label}, ${periodLabel} [${tag}]`,
    value: r.standardValue,
    unit: r.standardUnit,
    documentId: r.documentId ?? null,
    filename: r.documentName ?? null,
    location,
    kind: fromSheet ? "workbook" : r.provenancePage ? "page" : undefined,
    ...(r.reviewedAt ? { enteredAt: r.reviewedAt } : {}),
    ...(!fromSheet && hasRegion(r) ? { region: { x: r.provenanceBbox.x, y: r.provenanceBbox.y, width: r.provenanceBbox.width, height: r.provenanceBbox.height } } : {}),
    ...(r.provenanceSourceText ? { sourceText: r.provenanceSourceText } : {}),
  };
}

function streamRow(row: StreamCalendarRow): LeadRow {
  const { stream, annualRollup: a } = row;
  const declared = a.proformaAnnual ?? null;
  // With no month on the calendar the roll-up falls back to the pro forma; that is not evidence.
  const evidenced = a.completedMonthsCount > 0 ? a.value : null;
  const variance = declared !== null && evidenced !== null ? round(evidenced - declared) : null;
  const variancePct = variance !== null && declared ? round((variance / declared) * 100, 2) : null;
  let status: LeadStatus;
  let detail: string;
  if (evidenced === null) {
    status = "waiting";
    detail = "No month of evidence is on the calendar.";
  } else if (declared === null) {
    status = "undecided";
    detail = `${a.completedMonthsCount} of 12 months on the calendar; no annual pro forma figure to compare.`;
  } else if (!a.isComplete) {
    status = "waiting";
    detail = `${a.completedMonthsCount} of 12 months on the calendar; the roll-up is partial.`;
  } else {
    const off = variancePct === null ? 0 : Math.abs(variancePct);
    status = off > CALENDAR_INQUIRY_PCT ? "disagrees" : "agrees";
    detail = `12-month ${stream.aggregation.replace("_", " ")} roll-up against the pro forma annual figure.`;
  }
  const sources: DeskSourceRef[] = [];
  if (row.proformaAnnualReading) sources.push(sourceFrom(row, "annual", row.proformaAnnualReading));
  for (const cell of row.months) {
    for (const r of [cell.sourcing, cell.corroboration, cell.proforma]) {
      if (r) sources.push(sourceFrom(row, cell.label, r, cell));
    }
  }
  return {
    ruleId: `calendar_${stream.key}`,
    label: `${stream.label}: roll-up of the evidence against the pro forma`,
    category: CATEGORY_METADATA[stream.category].label,
    unit: stream.standardUnit,
    declared,
    evidenced,
    variance,
    variancePct,
    status,
    detail,
    band: `within ${CALENDAR_INQUIRY_PCT}% (product default)`,
    clause: CLAUSE,
    sources,
    decision: null,
  };
}

function stockRow(b: FuelStockBalance): LeadRow {
  const y = b.annual;
  const status: LeadStatus =
    y.status === "incomplete" ? "waiting" : y.status === "exceeds" ? "disagrees" : "agrees";
  return {
    ruleId: `calendar_stock_${b.fuel}`,
    label: `${b.label}: recorded consumption against the stock movement`,
    category: "Fuel stock balance",
    unit: b.unit,
    declared: y.consumption,
    evidenced: y.implied,
    variance: y.implied !== null && y.consumption !== null ? round(y.implied - y.consumption) : null,
    variancePct: y.residualPct === null || !Number.isFinite(y.residualPct) ? null : round(-y.residualPct, 2),
    status,
    detail:
      y.status === "incomplete"
        ? `Missing for the year: ${y.missing.join(", ")}.`
        : `Opening ${y.opening} + receipts ${y.receipts} - moved out ${y.transferOut ?? 0} - closing ${y.closing} = ${y.implied} ${b.unit} (Detailed Procedure 5(8)(ii)).${b.continuityBreaks.length ? ` Opening differs from the previous closing in ${b.continuityBreaks.map((c) => c.label).join(", ")}.` : ""}`,
    band: `within ${STOCK_RECONCILED_PCT}%, advisory to ${STOCK_ADVISORY_PCT}% (product default)`,
    clause: { ref: "BEE CCTS Detailed Procedure 5(8)(ii)", verified: false, specific: true },
    sources: [],
    decision: null,
  };
}

/** Streams with any reading, then each fuel's stock balance, in calendar order. */
export function calendarLeadSchedule(grid: CalendarGridData, stock: FuelStockBalance[]): LeadSchedule {
  const rows: LeadRow[] = [];
  for (const cat of grid.categories) {
    for (const r of cat.rows) {
      const active = r.proformaAnnualReading || r.months.some((m) => m.sourcing || m.corroboration || m.proforma);
      if (active) rows.push(streamRow(r));
    }
  }
  rows.push(...stock.map(stockRow));
  const counts: Record<LeadStatus, number> = { agrees: 0, disagrees: 0, waiting: 0, undecided: 0 };
  for (const r of rows) counts[r.status] += 1;
  return {
    rows,
    counts,
    undecided: rows.filter((r) => (r.status === "disagrees" || r.status === "waiting") && !r.decision).length,
    aggregate: null,
  };
}
