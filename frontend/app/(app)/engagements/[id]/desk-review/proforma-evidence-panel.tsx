"use client";

import { useState } from "react";
import Link from "next/link";
import type { CalendarReading, MonthCell, SourceType, StreamCalendarRow } from "@verifystack/backend/domain/calendar/index";
import { EvidencePageViewer } from "@/components/workbench/evidence-page-viewer";
import { DownloadLink, WorkbookViewer } from "./workbook-viewer";

export interface PreviewDocument {
  id: string;
  name: string;
  mimeType?: string | null;
  slot?: string | null;
  previewMode: "embed" | "sheet" | "none";
}

/** The fact committed to the calculation for a stream, by its binding path. */
export interface CommittedFact {
  id: string;
  value: number | null;
  unit: string | null;
  sourceText: string | null;
}

const LAYER_LABEL: Record<SourceType, string> = { sourcing: "Sourcing [S]", corroboration: "Corroboration [C]", proforma: "Pro forma [P]" };
const LAYER_TONE: Record<SourceType, string> = { sourcing: "text-blue-900", corroboration: "text-purple-900", proforma: "text-amber-900" };

const fmt = (n: number | null | undefined, d = 2) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: d });

const primary = (m: MonthCell) => m.sourcing ?? m.corroboration ?? m.proforma;

function locatorOf(r: CalendarReading): { sheet?: string; cellRef?: string } | null {
  const sheet = r.provenanceBbox?.sheet ?? r.meta?.locator?.sheet;
  const cellRef = r.provenanceBbox?.cellRef ?? r.meta?.locator?.cellRef;
  return sheet || cellRef ? { ...(sheet ? { sheet } : {}), ...(cellRef ? { cellRef } : {}) } : null;
}

const finite = (v: number | undefined): v is number => typeof v === "number" && Number.isFinite(v);

function regionOf(r: CalendarReading): { x: number; y: number; width: number; height: number } | null {
  const b = r.provenanceBbox;
  if (!b || locatorOf(r)) return null;
  const { x, y, width, height } = b;
  return finite(x) && finite(y) && finite(width) && finite(height) && width > 0 ? { x, y, width, height } : null;
}

/** The underlying readings of a month built from several daily rows, else the reading itself. */
function partsOf(r: CalendarReading, cell: MonthCell | undefined): CalendarReading[] {
  if (!r.id.startsWith("rollup-") || !cell) return [r];
  return (cell.allReadings ?? []).filter((x) => x.sourceType === r.sourceType);
}

/** One reading's document, opened where the reading came from. */
function SourceView({ reading, documents }: { reading: CalendarReading | null; documents: PreviewDocument[] }) {
  if (!reading) return <p className="p-4 text-xs text-mist-500">Click a cell above to open its source.</p>;
  const doc = reading.documentId ? documents.find((d) => d.id === reading.documentId) : undefined;
  if (!doc) {
    return (
      <p className="p-4 text-xs text-mist-600">
        This reading has no stored document{reading.documentName ? ` (${reading.documentName})` : ""}. It was entered on the ledger or built from other rows.
      </p>
    );
  }
  const loc = locatorOf(reading);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-mist-200 bg-white px-3 py-1.5 text-[11px]">
        <span className="truncate font-medium text-mist-800" title={doc.name}>
          {doc.name}
          <span className="ml-1 font-normal text-mist-500">
            {loc ? `· ${[loc.sheet, loc.cellRef].filter(Boolean).join("!")}` : reading.provenancePage ? `· page ${reading.provenancePage}` : ""}
          </span>
        </span>
        <DownloadLink documentId={doc.id} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-mist-100 p-2">
        {doc.previewMode === "sheet" ? (
          <div className="h-full bg-white">
            <WorkbookViewer key={`${doc.id}|${loc?.sheet}|${loc?.cellRef}`} documentId={doc.id} focus={loc ?? undefined} />
          </div>
        ) : doc.previewMode === "embed" ? (
          <EvidencePageViewer
            key={`${doc.id}|${reading.provenancePage}`}
            src={`/api/documents/${doc.id}/file`}
            mimeType={doc.mimeType}
            page={reading.provenancePage ?? 1}
            bbox={regionOf(reading)}
          />
        ) : (
          <p className="p-4 text-xs text-mist-600">No preview for this file type. Use Download.</p>
        )}
      </div>
    </div>
  );
}

/** What the ledger holds for the clicked cell, and what was committed to the calculation. */
function LedgerEntry({
  row,
  periodLabel,
  reading,
  fact,
  engagementId,
}: {
  row: StreamCalendarRow;
  periodLabel: string;
  reading: CalendarReading | null;
  fact: CommittedFact | undefined;
  engagementId: string;
}) {
  return (
    <div className="space-y-2 rounded border border-mist-200 bg-mist-50 p-3 text-[11px] text-mist-700">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-mist-900">Facts ledger entry</span>
        <Link href={`/engagements/${engagementId}/facts`} className="font-medium text-teal-800 underline underline-offset-2">
          Open the facts ledger
        </Link>
      </div>
      {reading ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          <dt className="text-mist-500">Stream</dt>
          <dd>
            {row.stream.label} <code className="text-mist-500">{row.stream.key}</code>
          </dd>
          <dt className="text-mist-500">Period · layer</dt>
          <dd>
            {periodLabel} · <span className={LAYER_TONE[reading.sourceType]}>{LAYER_LABEL[reading.sourceType]}</span>
          </dd>
          <dt className="text-mist-500">As stated</dt>
          <dd className="font-mono">
            {fmt(reading.valueNumeric, 3)} {reading.unit}
          </dd>
          <dt className="text-mist-500">In {row.stream.standardUnit}</dt>
          <dd className="font-mono">{fmt(reading.standardValue, 3)}</dd>
          <dt className="text-mist-500">State</dt>
          <dd>
            {reading.state}
            {reading.meta?.needsReview ? " · needs review" : ""}
          </dd>
          {reading.provenanceSourceText ? (
            <>
              <dt className="text-mist-500">Source text</dt>
              <dd className="italic">&ldquo;{reading.provenanceSourceText}&rdquo;</dd>
            </>
          ) : null}
        </dl>
      ) : (
        <p>No reading in this cell.</p>
      )}
      <div className="border-t border-mist-200 pt-2">
        <span className="text-mist-500">Committed to the calculation </span>
        <code className="text-mist-500">{row.stream.calcBindingPath}</code>
        {": "}
        {fact ? (
          <span className="font-mono text-mist-900">
            {fmt(fact.value, 3)} {fact.unit ?? ""}
          </span>
        ) : (
          <span>not yet. Commit the annual roll-ups from the facts ledger.</span>
        )}
      </div>
    </div>
  );
}

/**
 * Pro forma against evidence. Click a stream's annual pro forma figure or any month:
 * the pro forma document opens on the left at the cell or page the figure came from,
 * and the sourcing or corroboration document for that month opens on the right, with
 * its facts ledger entry and the fact committed to the calculation.
 */
export function ProformaEvidencePanel({
  rows,
  documents,
  engagementId,
  facts,
}: {
  rows: StreamCalendarRow[];
  documents: PreviewDocument[];
  engagementId: string;
  facts: Record<string, CommittedFact>;
}) {
  const [sel, setSel] = useState<{ streamKey: string; monthKey: string } | null>(
    rows[0] ? { streamKey: rows[0].stream.key, monthKey: "annual" } : null
  );
  const [layer, setLayer] = useState<SourceType | null>(null);
  const [part, setPart] = useState(0);

  const row = rows.find((r) => r.stream.key === sel?.streamKey) ?? null;
  const cell = row && sel && sel.monthKey !== "annual" ? row.months.find((m) => m.monthKey === sel.monthKey) : undefined;

  // Left: the pro forma reading for this stream (the month's own pro forma figure when there is one).
  const proformaReading = cell?.proforma ?? row?.proformaAnnualReading ?? null;

  // Right: the month's sourcing or corroboration reading; for the annual cell, the first month with evidence.
  const evidenceCell = cell ?? row?.months.find((m) => m.sourcing || m.corroboration);
  const layers = evidenceCell ? (["sourcing", "corroboration"] as const).filter((l) => evidenceCell[l]) : [];
  const activeLayer = layer && layers.includes(layer as "sourcing" | "corroboration") ? layer : layers[0] ?? null;
  const evidenceReading = evidenceCell && activeLayer ? (evidenceCell[activeLayer] ?? null) : null;
  const parts = evidenceReading ? partsOf(evidenceReading, evidenceCell) : [];
  const shownEvidence = parts[Math.min(part, parts.length - 1)] ?? evidenceReading;

  function pick(streamKey: string, monthKey: string) {
    setSel({ streamKey, monthKey });
    setLayer(null);
    setPart(0);
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-mist-300 bg-white p-6 text-center text-xs text-mist-500">
        No readings on the calendar yet. Import the pro forma and the monthly evidence first.
      </div>
    );
  }
  const months = rows[0]!.months;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-lg border border-mist-200 bg-white shadow-sm">
        <div className="border-b border-mist-200 bg-mist-50 p-3">
          <h4 className="text-xs font-semibold text-mist-900">Pro forma against evidence</h4>
          <p className="text-[11px] text-mist-500">
            Click the pro forma figure or a month. The pro forma opens on the left and that month&apos;s sourcing or corroboration document on the right, each at the cell or page the figure came from.
          </p>
        </div>
        <table className="w-full border-collapse text-left text-[11px]">
          <thead>
            <tr className="border-b border-mist-200 bg-mist-100/60 font-medium text-mist-700">
              <th className="sticky left-0 bg-mist-100 p-2">Stream</th>
              <th className="p-2 text-right text-amber-900">Pro forma [P]</th>
              {months.map((m) => (
                <th key={m.monthKey} className="p-2 text-right">
                  {m.label.split(" ")[0]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-mist-100">
            {rows.map((r) => {
              const isRow = sel?.streamKey === r.stream.key;
              const cls = (on: boolean) =>
                `p-2 text-right font-mono cursor-pointer hover:bg-teal-50 ${on ? "bg-teal-100 outline outline-1 outline-teal-600" : ""}`;
              return (
                <tr key={r.stream.key}>
                  <td className="sticky left-0 bg-white p-2 font-medium text-mist-900">
                    {r.stream.label} <span className="text-mist-500">({r.stream.standardUnit})</span>
                  </td>
                  <td className={cls(isRow && sel?.monthKey === "annual")} onClick={() => pick(r.stream.key, "annual")}>
                    {fmt(r.annualRollup.proformaAnnual ?? null)}
                  </td>
                  {r.months.map((m) => {
                    const p = primary(m);
                    return (
                      <td key={m.monthKey} className={cls(isRow && sel?.monthKey === m.monthKey)} onClick={() => pick(r.stream.key, m.monthKey)}>
                        {p ? (
                          <>
                            {fmt(p.standardValue, 1)}
                            <span className="ml-0.5 text-[9px] text-mist-500">
                              {m.sourcing ? "S" : ""}
                              {m.corroboration ? "C" : ""}
                              {m.proforma ? "P" : ""}
                            </span>
                          </>
                        ) : (
                          <span className="text-mist-300">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {row ? (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-lg border border-mist-200 bg-white shadow-sm">
            <div className="border-b border-mist-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              Pro forma · {row.stream.label} · {cell ? cell.label : "annual"}: {fmt(proformaReading?.standardValue ?? row.annualRollup.proformaAnnual ?? null, 3)} {row.stream.standardUnit}
            </div>
            <div className="h-[600px]">
              {proformaReading ? (
                <SourceView reading={proformaReading} documents={documents} />
              ) : (
                <p className="p-4 text-xs text-mist-600">No pro forma figure for this stream{cell ? " in this month" : ""}.</p>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg border border-mist-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center gap-2 border-b border-mist-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">
                <span>Evidence · {evidenceCell ? evidenceCell.label : "no month"}</span>
                {layers.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLayer(l);
                      setPart(0);
                    }}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${activeLayer === l ? "bg-white text-mist-900 shadow-xs" : "text-mist-600 hover:bg-white/60"}`}
                  >
                    {LAYER_LABEL[l]} {fmt(evidenceCell?.[l]?.standardValue, 3)}
                  </button>
                ))}
                {parts.length > 1 ? (
                  <select
                    value={Math.min(part, parts.length - 1)}
                    onChange={(e) => setPart(Number(e.target.value))}
                    className="ml-auto rounded border border-mist-300 bg-white px-1.5 py-0.5 text-[11px] font-normal"
                    aria-label="Daily row"
                  >
                    {parts.map((p, i) => (
                      <option key={p.id} value={i}>
                        {p.readingDate ?? p.startDate}: {fmt(p.standardValue, 3)}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <div className="h-[420px]">
                {evidenceCell ? (
                  <SourceView reading={shownEvidence} documents={documents} />
                ) : (
                  <p className="p-4 text-xs text-mist-600">No sourcing or corroboration reading for this stream yet.</p>
                )}
              </div>
            </div>
            <LedgerEntry
              row={row}
              periodLabel={evidenceCell ? evidenceCell.label : "annual"}
              reading={shownEvidence}
              fact={facts[row.stream.calcBindingPath]}
              engagementId={engagementId}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
