import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@verifystack/backend/lib/supabase/types";
import {
  CEMENT_STREAMS,
  CATEGORY_METADATA,
  getFiscalMonths,
  getStreamDefinition,
  calcFactFor,
  normalizeStreamValue,
  computeCellVariance,
  computeAnnualRollup,
  matchDateToMonthKey,
  fiscalYearWindow,
  type SourceType,
  type CalendarGridData,
  type StreamCalendarRow,
  type CalendarReading,
  type MonthCell,
  type CalendarGridCategory,
} from "@verifystack/backend/domain/calendar/index";

export function inferSourceType(
  doc?: { original_filename?: string | null; slot?: string | null; doc_type?: string | null } | null,
  fallbackMethod?: string
): SourceType {
  if (!doc) {
    if (fallbackMethod === "regex_propose" || fallbackMethod === "manual_entry") {
      return "corroboration";
    }
    return "sourcing";
  }

  const name = (doc.original_filename ?? "").toLowerCase();
  const slot = (doc.slot ?? "").toLowerCase();
  const type = (doc.doc_type ?? "").toLowerCase();

  // Pro forma return / declared figures
  if (
    slot === "proforma_workbook" ||
    slot === "form1" ||
    name.includes("proforma") ||
    name.includes("pro-forma") ||
    name.includes("form1") ||
    name.includes("form-1") ||
    name.includes("form_1") ||
    name.includes("form-sb")
  ) {
    return "proforma";
  }

  // Internal operational corroboration (ERP, SCADA, daily production, monthly registers, internal lab logs)
  if (
    name.includes("scada") ||
    name.includes("erp") ||
    name.includes("daily") ||
    name.includes("register") ||
    name.includes("log") ||
    name.includes("summary") ||
    slot === "petcoke_log" ||
    slot === "fuel_lab_log" ||
    type === "production_log" ||
    type === "fuel_lab_log"
  ) {
    return "corroboration";
  }

  // Primary sourcing (utility bills, invoices, GRN, weighbridge, delivery slips, NABL external certs)
  return "sourcing";
}

/**
 * Loads the complete 12-Month Calendar Grid for an engagement.
 * Binds primary sourcing, corroboration, and pro forma figures side-by-side.
 */
export async function loadCalendarGridForEngagement(
  supabase: SupabaseClient<Database>,
  engagementId: string,
  organizationId: string,
  opts?: { states?: readonly string[] }
): Promise<CalendarGridData> {
  // 1. Fetch engagement metadata for compliance year
  const { data: eng } = await supabase
    .from("engagements")
    .select("id, compliance_year, pack_id")
    .eq("id", engagementId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  const complianceYear = eng?.compliance_year ?? "FY2023-24";
  const months = getFiscalMonths(complianceYear);

  // 2. Fetch all documents to link names and infer source types
  const { data: docRows } = await supabase
    .from("documents")
    .select("id, original_filename, slot, doc_type")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId);

  const docMap = new Map((docRows ?? []).map((d) => [d.id, d]));

  // 3. Fetch evidence values from canonical_evidence_values
  const cevQuery = supabase
    .from("canonical_evidence_values")
    .select("*")
    .eq("engagement_id", engagementId)
    .eq("organization_id", organizationId);
  const { data: cevRows } = await (opts?.states
    ? cevQuery.in("state", [...opts.states] as Array<Database["public"]["Tables"]["canonical_evidence_values"]["Row"]["state"]>)
    : cevQuery.not("state", "in", '("rejected","withdrawn")')
  ).order("period_start", { ascending: true });

  // 4. Map raw CEVs into CalendarReadings
  const readings: CalendarReading[] = [];

  for (const row of cevRows ?? []) {
    const rawKey = row.canonical_key;
    const parts = rawKey.split("#");
    const baseKey = parts[0];
    const keySourceType = parts[1] as SourceType | undefined;

    const streamDef = getStreamDefinition(baseKey);
    if (!streamDef) continue; // Skip non-cement streams if any

    const doc = row.document_id ? docMap.get(row.document_id) : null;

    let sourceType: SourceType = keySourceType ?? "sourcing";
    if (!keySourceType) {
      if (row.registry_version?.startsWith("source_type:")) {
        sourceType = row.registry_version.replace("source_type:", "") as SourceType;
      } else {
        sourceType = inferSourceType(doc, row.extraction_method);
      }
    }

    // Determine monthKey: either from period_start, period_end, or document name
    let monthKey: string | null = null;
    if (row.period_kind === "annual") {
      monthKey = "annual";
    } else if (row.period_start) {
      monthKey = matchDateToMonthKey(row.period_start);
    } else if (row.period_end) {
      monthKey = matchDateToMonthKey(row.period_end);
    }

    if (!monthKey && doc?.original_filename) {
      monthKey = matchDateToMonthKey(doc.original_filename);
    }

    // Default to first month if totally unknown and not annual
    if (!monthKey) {
      monthKey = row.period_kind === "annual" ? "annual" : months[0].key;
    }

    const rawVal =
      row.state === "corrected" && row.correction_numeric !== null
        ? row.correction_numeric
        : (row.value_numeric ?? 0);

    const rawUnit =
      row.state === "corrected" && row.correction_unit
        ? row.correction_unit
        : (row.value_unit ?? streamDef.standardUnit);

    // A corrected row's correction wins over any stale original standard_value.
    const standardVal =
      row.state !== "corrected" && row.standard_value != null
        ? row.standard_value
        : normalizeStreamValue(rawVal, rawUnit, streamDef.standardUnit);

    const isDaily =
      row.period_kind === "daily" ||
      row.period_kind === "single_reading" ||
      (row.period_start !== null && row.period_start === row.period_end);
    const readingDate = isDaily ? row.period_start : null;

    const rm =
      row.reading_meta && typeof row.reading_meta === "object" && !Array.isArray(row.reading_meta)
        ? (row.reading_meta as Record<string, unknown>)
        : {};
    const loc =
      rm.locator && typeof rm.locator === "object" && !Array.isArray(rm.locator)
        ? (rm.locator as Record<string, unknown>)
        : null;
    const meta: NonNullable<CalendarReading["meta"]> = {};
    if (typeof rm.verified === "boolean") meta.verified = rm.verified;
    if (typeof rm.needsReview === "boolean") meta.needsReview = rm.needsReview;
    if (loc) {
      const locator: { sheet?: string; cellRef?: string } = {};
      if (typeof loc.sheet === "string") locator.sheet = loc.sheet;
      if (typeof loc.cellRef === "string") locator.cellRef = loc.cellRef;
      if (locator.sheet || locator.cellRef) meta.locator = locator;
    }

    readings.push({
      id: row.id,
      engagementId,
      streamKey: streamDef.key,
      monthKey,
      startDate: row.period_start ?? `${monthKey}-01`,
      endDate: row.period_end ?? `${monthKey}-28`,
      periodKind: (row.period_kind as CalendarReading["periodKind"] | null) ?? (isDaily ? "daily" : "monthly"),
      readingDate,
      sourceType,
      valueNumeric: rawVal,
      unit: rawUnit,
      standardValue: standardVal,
      standardUnit: streamDef.standardUnit,
      documentId: row.document_id,
      documentName: doc?.original_filename ?? null,
      provenancePage: row.provenance_page,
      provenanceBbox: row.provenance_bbox as { x: number; y: number; width: number; height: number } | null,
      provenanceSourceText: row.provenance_source_text,
      inputHash: row.input_hash,
      state: (row.state as "suggested" | "accepted" | "corrected") ?? "suggested",
      reviewedAt: row.reviewed_at,
      reviewedBy: row.reviewed_by,
      meta,
    });
  }

  // 5. Build weights lookup for weighted averages (e.g. coal_quantity weights for coal_gcv)
  const monthlyWeightsByStream = new Map<string, Map<string, number>>();
  for (const r of readings) {
    if (r.monthKey !== "annual") {
      let m = monthlyWeightsByStream.get(r.streamKey);
      if (!m) {
        m = new Map();
        monthlyWeightsByStream.set(r.streamKey, m);
      }
      m.set(r.monthKey, r.standardValue);
    }
  }

  // 6. Build Stream Rows
  const streamRows: StreamCalendarRow[] = [];
  const totalReadingsCount = readings.length;
  let complete12MonthStreams = 0;
  let varianceAlertsCount = 0;
  let activeStreamsCount = 0;

  for (const stream of CEMENT_STREAMS) {
    const streamReadings = readings.filter((r) => r.streamKey === stream.key);
    const hasAnyReadings = streamReadings.length > 0;
    if (hasAnyReadings) activeStreamsCount++;

    const proformaAnnual = streamReadings.find(
      (r) => r.monthKey === "annual" && r.sourceType === "proforma"
    );

    const monthsCells: MonthCell[] = months.map((m) => {
      const monthReadings = streamReadings.filter((r) => r.monthKey === m.key);
      const dailyReadings = monthReadings.filter(
        (r) => r.periodKind === "daily" || r.periodKind === "single_reading" || (r.startDate && r.startDate === r.endDate)
      );

      // Helper to resolve layer reading: if multiple daily readings exist and no single monthly bill, aggregate them!
      function resolveLayerReading(layer: SourceType): CalendarReading | undefined {
        const layerReadings = monthReadings.filter((r) => r.sourceType === layer);
        if (layerReadings.length === 0) return undefined;

        // Check if there is an explicit monthly bill/summary
        const monthlySummary = layerReadings.find((r) => r.periodKind === "monthly" || r.periodKind === "quarterly");
        if (monthlySummary && layerReadings.length === 1) return monthlySummary;

        // If multiple readings exist (or only daily readings exist), aggregate them!
        const dailyOrGranular = layerReadings.filter((r) => r !== monthlySummary);
        if (dailyOrGranular.length > 1 || (dailyOrGranular.length === 1 && !monthlySummary)) {
          if (stream.aggregation === "sum") {
            const totalVal = dailyOrGranular.reduce((acc, cur) => acc + cur.standardValue, 0);
            return {
              id: `rollup-${layer}-${m.key}`,
              engagementId,
              streamKey: stream.key,
              monthKey: m.key,
              startDate: m.startDate,
              endDate: m.endDate,
              periodKind: "monthly",
              sourceType: layer,
              valueNumeric: totalVal,
              unit: stream.standardUnit,
              standardValue: totalVal,
              standardUnit: stream.standardUnit,
              documentName: `${dailyOrGranular.length} daily reading(s)`,
              provenanceSourceText: `Sum of ${dailyOrGranular.length} daily readings: ${totalVal.toLocaleString()} ${stream.standardUnit}`,
              state: "accepted",
            };
          } else if (stream.aggregation === "weighted_mean") {
            const avgVal = dailyOrGranular.reduce((acc, cur) => acc + cur.standardValue, 0) / dailyOrGranular.length;
            return {
              id: `rollup-${layer}-${m.key}`,
              engagementId,
              streamKey: stream.key,
              monthKey: m.key,
              startDate: m.startDate,
              endDate: m.endDate,
              periodKind: "monthly",
              sourceType: layer,
              valueNumeric: Math.round(avgVal * 10) / 10,
              unit: stream.standardUnit,
              standardValue: Math.round(avgVal * 10) / 10,
              standardUnit: stream.standardUnit,
              documentName: `${dailyOrGranular.length} daily reading(s) (Avg)`,
              provenanceSourceText: `Average of ${dailyOrGranular.length} daily readings: ${avgVal.toFixed(1)} ${stream.standardUnit}`,
              state: "accepted",
            };
          }
        }

        return monthlySummary || layerReadings[0];
      }

      const sourcing = resolveLayerReading("sourcing");
      const corroboration = resolveLayerReading("corroboration");
      const proforma = resolveLayerReading("proforma");

      const { variancePercent, hasVarianceAlert } = computeCellVariance({
        sourcing,
        corroboration,
        proforma,
      });

      if (hasVarianceAlert) varianceAlertsCount++;

      const isComplete = Boolean(sourcing || corroboration || proforma);

      return {
        monthKey: m.key,
        label: m.label,
        startDate: m.startDate,
        endDate: m.endDate,
        sourcing,
        corroboration,
        proforma,
        allReadings: monthReadings,
        dailyReadings,
        dailyCount: dailyReadings.length,
        variancePercent,
        hasVarianceAlert,
        isComplete,
      };
    });

    const weightMap = stream.weightStreamKey
      ? monthlyWeightsByStream.get(stream.weightStreamKey)
      : undefined;

    const annualRollup = computeAnnualRollup(stream, monthsCells, proformaAnnual, weightMap);

    if (annualRollup.isComplete) complete12MonthStreams++;

    streamRows.push({
      stream,
      months: monthsCells,
      annualRollup,
      ...(proformaAnnual ? { proformaAnnualReading: proformaAnnual } : {}),
    });
  }

  // 7. Group into categories
  const categories: CalendarGridCategory[] = (
    Object.keys(CATEGORY_METADATA) as (keyof typeof CATEGORY_METADATA)[]
  ).map((catKey) => {
    const meta = CATEGORY_METADATA[catKey];
    const rows = streamRows.filter((r) => r.stream.category === catKey);
    return {
      category: catKey,
      label: meta.label,
      scope: meta.scope,
      rows,
    };
  });

  return {
    engagementId,
    complianceYear,
    months,
    categories,
    summary: {
      totalStreams: CEMENT_STREAMS.length,
      activeStreamsCount,
      complete12MonthStreams,
      totalReadingsCount,
      varianceAlertsCount,
    },
  };
}

/** Flags and locators kept in canonical_evidence_values.reading_meta (migration 0030). */
export interface ReadingMeta {
  verified?: boolean;
  needsReview?: boolean;
  derived?: boolean;
  unitAssumed?: boolean;
  locator?: { sheet?: string; cellRef?: string };
  rawId?: string;
  model?: string;
  inputHash?: string;
  [key: string]: unknown;
}

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

type CevInsert = Database["public"]["Tables"]["canonical_evidence_values"]["Insert"];

export interface CalendarReadingParams {
    engagementId: string;
    organizationId: string;
    streamKey: string;
    monthKey: string; // "2023-04" or "annual"
    readingDate?: string | null; // e.g. "2023-05-12" for single day readings
    sourceType: SourceType;
    valueNumeric: number;
    unit?: string | null;
    documentId?: string | null;
    provenancePage?: number | null;
    provenanceBbox?: {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      sheet?: string;
      cellRef?: string;
    } | null;
    provenanceSourceText?: string | null;
    reviewedBy?: string | null;
    state?: "suggested" | "accepted";
    complianceYear?: string;
    valueAsStated?: string | null;
    standardValue?: number | null;
    extractionMethod?: "ai_extraction" | "workbook_reader" | "manual_entry";
    confidence?: number | null;
    readingMeta?: ReadingMeta;
}

export type BuiltCalendarRow = { ok: true; row: CevInsert } | { ok: false; error: string };

/** Annual readings need the compliance year; true when it has to be looked up first. */
function needsComplianceYear(params: CalendarReadingParams): boolean {
  const state = params.state ?? (params.documentId ? "suggested" : "accepted");
  return (
    Boolean(getStreamDefinition(params.streamKey)) &&
    !(state === "accepted" && !params.reviewedBy) &&
    !params.readingDate &&
    params.monthKey === "annual" &&
    params.complianceYear === undefined
  );
}

async function complianceYearOf(supabase: SupabaseClient<Database>, engagementId: string, organizationId: string): Promise<string> {
  const { data: eng } = await supabase
    .from("engagements")
    .select("compliance_year")
    .eq("id", engagementId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  return eng?.compliance_year ?? "";
}

/**
 * Saves a new Calendar Reading into canonical_evidence_values.
 *
 * `state` defaults to "suggested" when a document is attached and "accepted"
 * otherwise. Annual periods come from the engagement's compliance year.
 */
export async function saveCalendarReading(
  supabase: SupabaseClient<Database>,
  params: CalendarReadingParams
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const p = needsComplianceYear(params)
    ? { ...params, complianceYear: await complianceYearOf(supabase, params.engagementId, params.organizationId) }
    : params;
  const built = buildCalendarReadingRow(p);
  if (!built.ok) return built;
  const { data, error } = await supabase.from("canonical_evidence_values").insert(built.row).select("id").single();
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, id: data.id };
}

/** Rows per insert. One call per chunk instead of one per reading. */
export const CALENDAR_INSERT_CHUNK = 500;

/**
 * Saves many readings with one insert per chunk, in order. A daily workbook can hold thousands of
 * readings; one round trip each ran past the serverless time limit. A chunk the database refuses is
 * retried row by row, so a bad reading is reported on its own and does not sink the others.
 */
export async function saveCalendarReadings(
  supabase: SupabaseClient<Database>,
  list: CalendarReadingParams[],
  chunkSize = CALENDAR_INSERT_CHUNK
): Promise<{ ok: boolean; id?: string; error?: string }[]> {
  const results: { ok: boolean; id?: string; error?: string }[] = new Array(list.length);
  const years = new Map<string, string>();
  const pending: { index: number; row: CevInsert }[] = [];
  for (let i = 0; i < list.length; i++) {
    let p = list[i]!;
    if (needsComplianceYear(p)) {
      const key = `${p.organizationId}|${p.engagementId}`;
      if (!years.has(key)) years.set(key, await complianceYearOf(supabase, p.engagementId, p.organizationId));
      p = { ...p, complianceYear: years.get(key)! };
    }
    const built = buildCalendarReadingRow(p);
    if (built.ok) pending.push({ index: i, row: built.row });
    else results[i] = built;
  }
  for (let start = 0; start < pending.length; start += chunkSize) {
    const chunk = pending.slice(start, start + chunkSize);
    const { data, error } = await supabase
      .from("canonical_evidence_values")
      .insert(chunk.map((c) => c.row))
      .select("id");
    if (!error && data && data.length === chunk.length) {
      chunk.forEach((c, k) => (results[c.index] = { ok: true, id: data[k]!.id }));
      continue;
    }
    // The whole chunk was refused (one bad row fails the statement): find which, one at a time.
    for (const c of chunk) {
      const one = await supabase.from("canonical_evidence_values").insert(c.row).select("id").single();
      results[c.index] = one.error ? { ok: false, error: one.error.message } : { ok: true, id: one.data.id };
    }
  }
  return results;
}

/** The canonical_evidence_values row for one reading. Pure: no database call. */
export function buildCalendarReadingRow(params: CalendarReadingParams): BuiltCalendarRow {
  const streamDef = getStreamDefinition(params.streamKey);
  if (!streamDef) {
    return { ok: false, error: `Unknown stream key: ${params.streamKey}` };
  }

  // 1-2. State and reviewer fields
  const state = params.state ?? (params.documentId ? "suggested" : "accepted");
  if (state === "accepted" && !params.reviewedBy) {
    return { ok: false, error: "accepted readings need reviewedBy" };
  }

  // 3. Period dates
  let periodKind: "daily" | "monthly" | "annual";
  let startDate: string;
  let endDate: string;
  const monthMatch = MONTH_KEY_RE.exec(params.monthKey);

  if (params.readingDate) {
    periodKind = "daily";
    startDate = params.readingDate;
    endDate = params.readingDate;
  } else if (monthMatch) {
    const y = Number(monthMatch[1]);
    const m = Number(monthMatch[2]);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    periodKind = "monthly";
    startDate = `${params.monthKey}-01`;
    endDate = `${params.monthKey}-${String(lastDay).padStart(2, "0")}`;
  } else if (params.monthKey === "annual") {
    // The callers look the year up when it is not given (saveCalendarReading, saveCalendarReadings).
    const label = params.complianceYear ?? "";
    const window = fiscalYearWindow(label);
    if (!window) {
      return {
        ok: false,
        error: `Cannot place an annual reading: compliance year "${label}" is not an FY label`,
      };
    }
    periodKind = "annual";
    startDate = window.start;
    endDate = window.end;
  } else {
    return { ok: false, error: `Invalid monthKey "${String(params.monthKey).slice(0, 40)}"` };
  }

  // 4. Values
  const unit = params.unit || streamDef.standardUnit;
  const standardVal =
    params.standardValue ?? normalizeStreamValue(params.valueNumeric, unit, streamDef.standardUnit);
  const valueAsStated = params.valueAsStated ?? String(params.valueNumeric);

  // 5. Provenance. The bbox needs a page (cev_snip_complete).
  const page = params.provenancePage ?? null;
  const bbox = page != null ? ((params.provenanceBbox as unknown as Json) ?? null) : null;
  const sourceText =
    params.provenanceSourceText ??
    (params.documentId ? null : `Manual reading for ${streamDef.label}`);

  // 6. Extraction method keeps cev_ai_provenance satisfied
  const extractionMethod =
    params.extractionMethod ??
    (params.documentId ? (page != null ? "ai_extraction" : "workbook_reader") : "manual_entry");

  // 7. reading_meta, with the sheet/cell locator for Excel readings
  const meta: ReadingMeta = { ...(params.readingMeta ?? {}) };
  const bb = params.provenanceBbox;
  if (page == null && bb && (bb.sheet || bb.cellRef) && !meta.locator) {
    meta.locator = {
      ...(bb.sheet ? { sheet: bb.sheet } : {}),
      ...(bb.cellRef ? { cellRef: bb.cellRef } : {}),
    };
  }

  // 8. Hashes
  const inputHash = createHash("sha256")
    .update(`${params.documentId ?? "manual"}|${page ?? "na"}|${params.provenanceSourceText ?? ""}`)
    .digest("hex");
  const outputHash = createHash("sha256")
    .update(`${params.streamKey}|${params.monthKey}|${params.sourceType}|${standardVal}|${streamDef.standardUnit}`)
    .digest("hex");

  const canonicalKey = params.readingDate
    ? `${streamDef.key}#${params.sourceType}#${params.readingDate}`
    : `${streamDef.key}#${params.sourceType}`;
  const registryVersion = `source_type:${params.sourceType}`;

  return {
    ok: true,
    row: {
      organization_id: params.organizationId,
      engagement_id: params.engagementId,
      canonical_key: canonicalKey,
      registry_version: registryVersion,
      extraction_method: extractionMethod,
      document_id: params.documentId ?? null,
      period_kind: periodKind,
      period_start: startDate,
      period_end: endDate,
      value_numeric: params.valueNumeric,
      value_unit: unit,
      value_as_stated: valueAsStated,
      standard_value: standardVal,
      standard_unit: streamDef.standardUnit,
      confidence: params.confidence ?? null,
      provenance_page: page,
      provenance_bbox: bbox,
      provenance_source_text: sourceText,
      reading_meta: meta as unknown as Json,
      input_hash: inputHash,
      output_hash: outputHash,
      state,
      reviewed_by: state === "accepted" ? (params.reviewedBy ?? null) : null,
      reviewed_at: state === "accepted" ? new Date().toISOString() : null,
    },
  };
}
/**
 * Commits verified Annual Roll-Ups to the facts table and/or canonical_evidence_values
 * so calculation runs can consume them deterministically with zero multiple-value conflicts.
 */
export async function commitAnnualRollupsToCalculation(
  supabase: SupabaseClient<Database>,
  engagementId: string,
  organizationId: string
): Promise<{ committed: number; rollups: Record<string, number>; error?: string }> {
  const grid = await loadCalendarGridForEngagement(supabase, engagementId, organizationId, {
    states: ["accepted", "corrected"],
  });
  const window = fiscalYearWindow(grid.complianceYear);
  if (!window) {
    return {
      committed: 0,
      rollups: {},
      error: `compliance year "${grid.complianceYear}" is not a recognized financial year`,
    };
  }
  const rollups: Record<string, number> = {};
  let committed = 0;

  for (const cat of grid.categories) {
    for (const row of cat.rows) {
      const annualVal = row.annualRollup.value;
      if (annualVal !== null && Number.isFinite(annualVal)) {
        const stream = row.stream;
        rollups[stream.calcBindingPath] = annualVal;

        // Check if an accepted annual CEV already exists for this stream
        const annualKey = `${stream.key}#${row.annualRollup.sourceType}`;
        const { data: existingAnnual } = await supabase
          .from("canonical_evidence_values")
          .select("id")
          .eq("engagement_id", engagementId)
          .eq("organization_id", organizationId)
          .eq("canonical_key", annualKey)
          .eq("period_kind", "annual")
          .maybeSingle();

        // Opening and closing stock are both point-in-time values.
        const aggMethod =
          stream.aggregation === "latest" || stream.aggregation === "first"
            ? "point_in_time"
            : stream.aggregation;

        if (existingAnnual) {
          await (supabase.from("canonical_evidence_values") as unknown as { update: (vals: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<unknown> } })
            .update({
              value_numeric: annualVal,
              standard_value: annualVal,
              standard_unit: stream.standardUnit,
              aggregation_method: aggMethod,
              aggregated_child_count: row.annualRollup.completedMonthsCount,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingAnnual.id);
        } else {
          await supabase.from("canonical_evidence_values").insert({
            organization_id: organizationId,
            engagement_id: engagementId,
            canonical_key: annualKey,
            registry_version: `source_type:${row.annualRollup.sourceType}`,
            extraction_method: "workbook_reader",
            period_kind: "annual",
            period_start: window.start,
            period_end: window.end,
            value_numeric: annualVal,
            value_unit: stream.standardUnit,
            value_as_stated: String(annualVal),
            standard_value: annualVal,
            standard_unit: stream.standardUnit,
            provenance_page: 1,
            provenance_source_text: `Verified 12-month annual roll-up for ${stream.label}`,
            state: "accepted",
            aggregation_method: aggMethod,
            aggregated_child_count: row.annualRollup.completedMonthsCount,
          });
        }

        // Also update or insert in public.facts by field_path so legacy calculation runners bind cleanly.
        // The fact carries a unit the calculation reads ("Million SCM" becomes SCM).
        const calcFact = calcFactFor(stream, annualVal);
        const { data: existingFact } = await supabase
          .from("facts")
          .select("id")
          .eq("engagement_id", engagementId)
          .eq("organization_id", organizationId)
          .eq("field_path", stream.calcBindingPath)
          .maybeSingle();

        if (existingFact) {
          await (supabase.from("facts") as unknown as { update: (vals: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<unknown> } })
            .update({
              value_json: calcFact.value,
              unit: calcFact.unit,
              canonical_key: stream.key,
              period_start: window.start,
              period_end: window.end,
              period_status: "known",
              provenance_type: "document_page",
              source_text: `Verified annual roll-up for ${stream.label}`,
            })
            .eq("id", existingFact.id);
        } else {
          await supabase.from("facts").insert({
            organization_id: organizationId,
            engagement_id: engagementId,
            field_path: stream.calcBindingPath,
            value_json: calcFact.value,
            unit: calcFact.unit,
            canonical_key: stream.key,
            period_start: window.start,
            period_end: window.end,
            period_status: "known",
            provenance_type: "document_page",
            source_text: `Verified annual roll-up for ${stream.label}`,
          });
        }

        committed++;
      }
    }
  }

  return { committed, rollups };
}
