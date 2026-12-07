import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildBinder, collectAssertions } from "../submission/binder";
import { calendarLeadSchedule, readingLocation } from "./binderSchedule";
import {
  computeAnnualRollup,
  computeStockBalances,
  getFiscalMonths,
  getStreamDefinition,
  type CalendarGridData,
  type CalendarReading,
  type MonthCell,
  type SourceType,
  type StreamCalendarRow,
} from "./index";

const MONTHS = getFiscalMonths("FY2023-24");

function reading(streamKey: string, monthKey: string, value: number, sourceType: SourceType, extra: Partial<CalendarReading> = {}): CalendarReading {
  return {
    id: `${streamKey}-${monthKey}-${sourceType}`,
    engagementId: "eng-1",
    streamKey,
    monthKey,
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-28`,
    sourceType,
    valueNumeric: value,
    unit: "t",
    standardValue: value,
    standardUnit: "t",
    state: "accepted",
    ...extra,
  };
}

function row(key: string, monthly: number, proformaAnnual: number | null, extra: (m: string) => Partial<CalendarReading> = () => ({})): StreamCalendarRow {
  const stream = getStreamDefinition(key)!;
  const months: MonthCell[] = MONTHS.map((m) => ({
    monthKey: m.key,
    label: m.label,
    startDate: m.startDate,
    endDate: m.endDate,
    sourcing: reading(key, m.key, monthly, "sourcing", extra(m.key)),
    isComplete: true,
  }));
  const pf = proformaAnnual === null ? undefined : reading(key, "annual", proformaAnnual, "proforma", { documentId: "doc-pf", documentName: "proforma.xlsx", meta: { locator: { sheet: "Form 1", cellRef: "D12" } } });
  return { stream, months, annualRollup: computeAnnualRollup(stream, months, pf), ...(pf ? { proformaAnnualReading: pf } : {}) };
}

function grid(rows: StreamCalendarRow[]): CalendarGridData {
  return {
    engagementId: "eng-1",
    complianceYear: "FY2023-24",
    months: MONTHS,
    categories: [{ category: "production", label: "Production", scope: "production", rows }],
    summary: { totalStreams: rows.length, activeStreamsCount: rows.length, complete12MonthStreams: rows.length, totalReadingsCount: 0, varianceAlertsCount: 0 },
  };
}

describe("calendarLeadSchedule", () => {
  it("sets each stream's 12-month roll-up against the pro forma and grades it by the page's 5% line", () => {
    const g = grid([row("clinker_production", 1000, 12_000), row("opc_production", 500, 5_000)]);
    const s = calendarLeadSchedule(g, computeStockBalances(g));
    const [clinker, opc] = s.rows;
    expect(clinker).toMatchObject({ declared: 12_000, evidenced: 12_000, variance: 0, status: "agrees", unit: "t" });
    expect(opc).toMatchObject({ declared: 5_000, evidenced: 6_000, variance: 1_000, variancePct: 20, status: "disagrees" });
    expect(s.counts).toMatchObject({ agrees: 1, disagrees: 1 });
    expect(s.undecided).toBe(1);
  });

  it("cites every reading with its document and cell, the pro forma first", () => {
    const g = grid([row("clinker_production", 1000, 12_000)]);
    const [r] = calendarLeadSchedule(g, []).rows;
    expect(r!.sources).toHaveLength(13);
    expect(r!.sources[0]).toMatchObject({ label: "Total Clinker Production, annual [P, accepted]", documentId: "doc-pf", location: "Form 1!D12", kind: "workbook" });
  });

  it("does not count the pro forma fallback as evidence when no month is on the calendar", () => {
    const stream = getStreamDefinition("clinker_production")!;
    const empty: MonthCell[] = MONTHS.map((m) => ({ monthKey: m.key, label: m.label, startDate: m.startDate, endDate: m.endDate, isComplete: false }));
    const pf = reading("clinker_production", "annual", 12_000, "proforma");
    const r: StreamCalendarRow = { stream, months: empty, annualRollup: computeAnnualRollup(stream, empty, pf), proformaAnnualReading: pf };
    expect(calendarLeadSchedule(grid([r]), []).rows[0]).toMatchObject({ evidenced: null, status: "waiting" });
  });

  it("locates a PDF reading by page and a workbook reading by sheet and cell", () => {
    expect(readingLocation(reading("x", "2023-04", 1, "sourcing", { provenancePage: 3 }))).toBe("p. 3");
    expect(readingLocation(reading("x", "2023-04", 1, "sourcing", { meta: { locator: { sheet: "Apr", cellRef: "B7" } } }))).toBe("Apr!B7");
  });
});

describe("binder from the calendar", () => {
  it("builds a PDF and binds the page a PDF reading came from, with its region", async () => {
    const src = await PDFDocument.create();
    src.addPage([300, 400]).drawText("Invoice page 1", { x: 20, y: 360, size: 10 });
    src.addPage([300, 400]).drawText("Clinker 1,000 t", { x: 30, y: 300, size: 10 });
    const bytes = await src.save();
    const g = grid([
      row("clinker_production", 1000, 12_000, (m) =>
        m === "2023-04" ? { documentId: "doc-bill", documentName: "bill.pdf", provenancePage: 2, provenanceBbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 }, provenanceSourceText: "Clinker 1,000 t" } : {}
      ),
    ]);
    const schedule = calendarLeadSchedule(g, []);
    const documents = [
      { id: "doc-bill", filename: "bill.pdf", sha256: "a".repeat(64), mimeType: "application/pdf", bytes },
      { id: "doc-pf", filename: "proforma.xlsx", sha256: "b".repeat(64), mimeType: "application/vnd.ms-excel" },
    ];
    const cited = collectAssertions(schedule, documents).filter((a) => a.kind === "page");
    expect(cited).toHaveLength(1);
    expect(cited[0]).toMatchObject({ page: 2, region: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 } });

    const input = {
      generatedAt: "2024-04-30T00:00:00.000Z",
      engagement: { id: "eng-1", clientName: "Plant", plantName: null, packId: "CCTS-CEMENT-v1", packVersion: "1.0.0", complianceYear: "FY2023-24" },
      run: { id: "calendar-abc", at: "2024-04-30T00:00:00.000Z" },
      schedule,
      findings: [],
      documents,
      signoffs: [],
      notes: [],
      aggregateNote: "No aggregate here.",
    };
    const a = await buildBinder(input);
    const b = await buildBinder(input);
    expect(a.evidencePages).toBe(1);
    expect(a.notBound).toEqual([]);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    expect((await PDFDocument.load(a.bytes)).getPageCount()).toBe(a.pages);
  });
});
