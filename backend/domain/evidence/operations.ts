/**
 * Canonical Evidence Values — domain operations.
 *
 * All writes go through the service-role client (same pattern as facts and
 * desk_readings). No model output ever reaches the DB without first entering
 * state 'suggested' and being accepted by an auditor.
 *
 * Working agreement reminders baked into this module:
 *   - Code computes; models never do.
 *     standard_value is always computed here, never taken from an AI response.
 *   - Every accepted/corrected value must carry provenance.
 *     The insert guards enforce this for ai_extraction rows.
 *   - Append-only. No accepted row's evidence columns are ever mutated.
 *   - Escalate rather than improvise on regulatory values.
 *     This module never infers emission factors or regulatory thresholds.
 */

import "server-only";

import { createHash } from "crypto";
import { createDataClient } from "../../lib/supabase/admin";
import {
  type AcceptCevInput,
  type CanonicalEvidenceValue,
  type CevPeriodKind,
  type CorrectCevInput,
  type CreateCevFromExtraction,
  type CreateCevFromProposal,
  type RejectCevInput,
  type WithdrawCevInput,
} from "./types";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Compute the input hash from document file hash + extraction params. */
function computeInputHash(params: {
  documentFileHash: string;
  extractionParams: string; // JSON-serialised extraction config
  promptVersion: string;
}): string {
  return createHash("sha256")
    .update(`${params.documentFileHash}|${params.extractionParams}|${params.promptVersion}`)
    .digest("hex");
}

/** Compute the output hash from the extracted value + provenance. */
function computeOutputHash(params: {
  valueNumeric: number | null;
  valueUnit: string | null;
  provenance_page: number | null;
  provenance_source_text: string | null;
}): string {
  const parts = [
    params.valueNumeric !== null ? String(params.valueNumeric) : "null",
    params.valueUnit ?? "null",
    params.provenance_page !== null ? String(params.provenance_page) : "null",
    params.provenance_source_text ?? "null",
  ];
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

/** Derive period start from period_kind when only a date string is provided. */
function coercePeriodDates(
  kind: CevPeriodKind,
  start: string | undefined,
  end: string | undefined
): { period_start: string | null; period_end: string | null } {
  if (kind === "single_reading" || kind === "document_period") {
    return { period_start: null, period_end: null };
  }
  return {
    period_start: start ?? null,
    period_end: end ?? null,
  };
}

// ---------------------------------------------------------------------------
// Create operations
// ---------------------------------------------------------------------------

/**
 * Create a canonical evidence value from an AI extraction result.
 * The row starts in state 'suggested' and must be auditor-accepted.
 *
 * standard_value is NOT taken from AI output. The caller must compute it
 * using the registry's normalizeQuantity() function before calling this.
 */
export async function createCevFromExtraction(
  input: CreateCevFromExtraction & {
    standard_value?: number;
    standard_unit?: string;
    document_file_hash: string;
    extraction_params: string;
    prompt_version: string;
  }
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("createCevFromExtraction: database client not available");

  const { period_start, period_end } = coercePeriodDates(
    input.period_kind,
    input.period_start,
    input.period_end
  );

  const input_hash = computeInputHash({
    documentFileHash: input.document_file_hash,
    extractionParams: input.extraction_params,
    promptVersion: input.prompt_version,
  });

  const output_hash = computeOutputHash({
    valueNumeric: input.value_numeric ?? null,
    valueUnit: input.value_unit ?? null,
    provenance_page: input.provenance_page,
    provenance_source_text: input.provenance_source_text,
  });

  const { data, error } = await db
    .from("canonical_evidence_values")
    .insert({
      organization_id: input.organization_id,
      engagement_id: input.engagement_id,
      canonical_key: input.canonical_key,
      registry_version: input.registry_version,
      extraction_method: "ai_extraction",
      document_id: input.document_id,
      extracted_field_id: input.extracted_field_id,
      period_kind: input.period_kind,
      period_start,
      period_end,
      value_numeric: input.value_numeric ?? null,
      value_text: null,
      value_unit: input.value_unit ?? null,
      value_as_stated: input.value_as_stated ?? null,
      standard_value: input.standard_value ?? null,
      standard_unit: input.standard_unit ?? null,
      confidence: input.confidence,
      provenance_page: input.provenance_page,
      provenance_bbox: (input.provenance_bbox ?? null) as import("../../lib/supabase/types").Json | null,
      provenance_source_text: input.provenance_source_text,
      input_hash,
      output_hash,
      state: "suggested",
      proposed_by: input.proposed_by ?? null,
    })
    .select()
    .single();

  if (error) throw new Error(`createCevFromExtraction: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}

/**
 * Create a canonical evidence value from a regex-proposed corroboration
 * drawer suggestion. The row starts in state 'suggested'. An auditor must
 * accept it before it feeds desk-review checks.
 *
 * This replaces the previous pattern of persisting to desk_readings directly
 * from propose.ts without an acceptance step.
 */
export async function createCevFromProposal(
  input: CreateCevFromProposal
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("createCevFromProposal: database client not available");

  const { period_start, period_end } = coercePeriodDates(
    input.period_kind,
    input.period_start,
    input.period_end
  );

  const { data, error } = await db
    .from("canonical_evidence_values")
    .insert({
      organization_id: input.organization_id,
      engagement_id: input.engagement_id,
      canonical_key: input.canonical_key,
      registry_version: input.registry_version,
      extraction_method: "regex_propose",
      document_id: input.document_id ?? null,
      desk_reading_id: input.desk_reading_id ?? null,
      period_kind: input.period_kind,
      period_start,
      period_end,
      value_numeric: input.value_numeric ?? null,
      value_text: input.value_text ?? null,
      value_unit: input.value_unit ?? null,
      value_as_stated: input.value_as_stated ?? null,
      standard_value: input.standard_value ?? null,
      standard_unit: input.standard_unit ?? null,
      provenance_page: input.provenance_page ?? null,
      provenance_bbox: (input.provenance_bbox ?? null) as import("../../lib/supabase/types").Json | null,
      provenance_source_text: input.provenance_source_text ?? null,
      state: "suggested",
      proposed_by: null, // automated
    })
    .select()
    .single();

  if (error) throw new Error(`createCevFromProposal: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------

/**
 * Accept a suggested or pending_review canonical evidence value.
 * Only 'suggested' and 'pending_review' rows may be accepted.
 */
export async function acceptCanonicalEvidenceValue(
  input: AcceptCevInput
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("acceptCanonicalEvidenceValue: database client not available");

  // Fetch current state first to guard invalid transitions
  const { data: current, error: fetchError } = await db
    .from("canonical_evidence_values")
    .select("state, engagement_id, organization_id")
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .single();

  if (fetchError || !current) throw new Error("acceptCanonicalEvidenceValue: row not found");
  if (!["suggested", "pending_review"].includes(current.state)) {
    throw new Error(
      `acceptCanonicalEvidenceValue: row is in state '${current.state}'; only suggested or pending_review rows may be accepted`
    );
  }

  const { data, error } = await db
    .from("canonical_evidence_values")
    .update({
      state: "accepted",
      reviewed_by: input.reviewed_by,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .select()
    .single();

  if (error) throw new Error(`acceptCanonicalEvidenceValue: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}

/**
 * Correct a suggested, pending_review, or accepted canonical evidence value.
 * The original extracted value is preserved; the correction is stored in the
 * correction_* columns. A correction_note is mandatory.
 */
export async function correctCanonicalEvidenceValue(
  input: CorrectCevInput
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("correctCanonicalEvidenceValue: database client not available");

  if (!input.correction_numeric && !input.correction_text) {
    throw new Error("correctCanonicalEvidenceValue: at least one of correction_numeric or correction_text is required");
  }
  if (!input.correction_note || input.correction_note.trim().length < 8) {
    throw new Error("correctCanonicalEvidenceValue: correction_note must be at least 8 characters");
  }

  const { data: current, error: fetchError } = await db
    .from("canonical_evidence_values")
    .select("state")
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .single();

  if (fetchError || !current) throw new Error("correctCanonicalEvidenceValue: row not found");
  if (!["suggested", "pending_review", "accepted"].includes(current.state)) {
    throw new Error(
      `correctCanonicalEvidenceValue: row is in state '${current.state}'; only suggested, pending_review, or accepted rows may be corrected`
    );
  }

  const { data, error } = await db
    .from("canonical_evidence_values")
    .update({
      state: "corrected",
      reviewed_by: input.reviewed_by,
      reviewed_at: new Date().toISOString(),
      correction_numeric: input.correction_numeric ?? null,
      correction_text: input.correction_text ?? null,
      correction_unit: input.correction_unit ?? null,
      correction_note: input.correction_note,
    })
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .select()
    .single();

  if (error) throw new Error(`correctCanonicalEvidenceValue: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}

/**
 * Reject a suggested or pending_review canonical evidence value.
 * Rejected rows stay in the DB for audit purposes.
 */
export async function rejectCanonicalEvidenceValue(
  input: RejectCevInput
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("rejectCanonicalEvidenceValue: database client not available");

  const { data: current, error: fetchError } = await db
    .from("canonical_evidence_values")
    .select("state")
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .single();

  if (fetchError || !current) throw new Error("rejectCanonicalEvidenceValue: row not found");
  if (!["suggested", "pending_review"].includes(current.state)) {
    throw new Error(
      `rejectCanonicalEvidenceValue: row is in state '${current.state}'; only suggested or pending_review rows may be rejected (use withdraw for accepted/corrected rows)`
    );
  }

  const { data, error } = await db
    .from("canonical_evidence_values")
    .update({
      state: "rejected",
      reviewed_by: input.reviewed_by,
      reviewed_at: new Date().toISOString(),
      correction_note: input.rejection_note ?? null,
    })
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .select()
    .single();

  if (error) throw new Error(`rejectCanonicalEvidenceValue: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}

/**
 * Withdraw an accepted or corrected canonical evidence value.
 * This is the append-only equivalent of "undo" — the row transitions to
 * 'withdrawn' and the fact_id link is severed (the caller must also withdraw
 * the downstream facts row separately via withdraw_fact()).
 *
 * A withdrawal_reason of at least 8 characters is required.
 */
export async function withdrawCanonicalEvidenceValue(
  input: WithdrawCevInput
): Promise<CanonicalEvidenceValue> {
  const db = createDataClient();
  if (!db) throw new Error("withdrawCanonicalEvidenceValue: database client not available");

  if (!input.withdrawal_reason || input.withdrawal_reason.trim().length < 8) {
    throw new Error("withdrawCanonicalEvidenceValue: withdrawal_reason must be at least 8 characters");
  }

  const { data: current, error: fetchError } = await db
    .from("canonical_evidence_values")
    .select("state, fact_id")
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .single();

  if (fetchError || !current) throw new Error("withdrawCanonicalEvidenceValue: row not found");
  if (!["accepted", "corrected"].includes(current.state)) {
    throw new Error(
      `withdrawCanonicalEvidenceValue: row is in state '${current.state}'; only accepted or corrected rows may be withdrawn`
    );
  }

  if (current.fact_id) {
    // Surface to the caller — they must withdraw the fact first.
    throw new Error(
      `withdrawCanonicalEvidenceValue: row has a downstream fact (${current.fact_id}). ` +
        "Call withdraw_fact() on the facts row first, then retry this withdrawal."
    );
  }

  const { data, error } = await db
    .from("canonical_evidence_values")
    .update({
      state: "withdrawn",
      withdrawal_reason: input.withdrawal_reason.trim(),
      withdrawn_by: input.withdrawn_by,
      withdrawn_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("engagement_id", input.engagement_id)
    .eq("organization_id", input.organization_id)
    .select()
    .single();

  if (error) throw new Error(`withdrawCanonicalEvidenceValue: ${error.message}`);
  return data as unknown as CanonicalEvidenceValue;
}
