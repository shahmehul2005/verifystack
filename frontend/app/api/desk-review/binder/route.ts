import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { contentDisposition } from "@verifystack/backend/lib/evidence";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { loadCalendarGridForEngagement } from "@verifystack/backend/lib/data/calendarStore";
import { computeStockBalances } from "@verifystack/backend/domain/calendar/stockBalance";
import { calendarLeadSchedule } from "@verifystack/backend/domain/calendar/binderSchedule";
import {
  binderSha256,
  buildBinder,
  collectAssertions,
  isBindable,
  stableStringify,
  type BinderDocument,
  type BinderFinding,
} from "@verifystack/backend/domain/submission/binder";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const maxDuration = 120;

/** A cited file larger than this is listed in the binder but not bound in. */
const MAX_FILE_BYTES = 30 * 1024 * 1024;

const Query = z.object({ engagementId: z.string().uuid() });

const parseMagnitude = (value: unknown): { value: number; unit: string } | null => {
  if (!value || typeof value !== "object") return null;
  const v = value as { value?: unknown; unit?: unknown };
  return typeof v.value === "number" && typeof v.unit === "string" ? { value: v.value, unit: v.unit } : null;
};

/**
 * Download the desk-review binder: the calendar desk review as the Desk review page
 * shows it (each stream's 12-month roll-up against the pro forma, and each fuel's stock
 * balance), the engagement's findings, an index of every reading with its file hash and
 * page or cell, and the cited PDF and image pages. Built from what is stored; nothing
 * comes from the request but the engagement id. The file's SHA-256 and the content
 * digest are recorded in the audit log and returned in headers.
 */
export async function GET(req: Request) {
  try {
    const session = await requireCapability("review.decide");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
    if (!parsed.success) return Response.json({ ok: false, error: "Invalid request" }, { status: 400 });
    const { engagementId } = parsed.data;

    const engagement = await getEngagement(engagementId, organizationId);
    if (!engagement) return Response.json({ ok: false, error: "Not found" }, { status: 404 });
    const supabase = createServiceClient();
    if (!supabase) return Response.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    const grid = await loadCalendarGridForEngagement(supabase, engagementId, organizationId);
    const schedule = calendarLeadSchedule(grid, computeStockBalances(grid));
    if (schedule.rows.length === 0) {
      return Response.json(
        { ok: false, error: "The calendar has no readings yet. Import or extract evidence first, then download the binder." },
        { status: 409 }
      );
    }

    const [findingRows, docRows, signoffRows, latestRow] = await Promise.all([
      supabase
        .from("findings")
        .select("rule_id, title, severity, state, clause_ref, detail, required_response, magnitude")
        .eq("engagement_id", engagementId)
        .eq("organization_id", organizationId)
        .order("rule_id", { ascending: true }),
      supabase
        .from("documents")
        .select("id, original_filename, sha256, mime_type, storage_path, byte_size")
        .eq("engagement_id", engagementId)
        .eq("organization_id", organizationId),
      supabase
        .from("signoffs")
        .select("role, attestor_name, statement, created_at, report_hash")
        .eq("engagement_id", engagementId)
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: true }),
      supabase
        .from("canonical_evidence_values")
        .select("updated_at")
        .eq("engagement_id", engagementId)
        .eq("organization_id", organizationId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (findingRows.error) throw new Error(findingRows.error.message);
    if (docRows.error) throw new Error(docRows.error.message);
    if (signoffRows.error) throw new Error(signoffRows.error.message);

    // Bind in only the files a cited page comes from.
    const baseDocs = new Map((docRows.data ?? []).map((d) => [d.id, d]));
    const draft: BinderDocument[] = (docRows.data ?? []).map((d) => ({ id: d.id, filename: d.original_filename, sha256: d.sha256, mimeType: d.mime_type }));
    const assertions = collectAssertions(schedule, draft);
    const cited = new Set(assertions.filter((a) => isBindable(a.kind) && a.documentId && a.page).map((a) => a.documentId as string));
    const documents: BinderDocument[] = await Promise.all(
      draft.map(async (d) => {
        const row = baseDocs.get(d.id)!;
        if (!cited.has(d.id) || row.byte_size > MAX_FILE_BYTES) return d;
        const { data: blob, error } = await supabase.storage.from("evidence").download(row.storage_path);
        if (error || !blob) return d;
        return { ...d, bytes: new Uint8Array(await blob.arrayBuffer()) };
      })
    );

    const findings: BinderFinding[] = (findingRows.data ?? []).map((f) => ({
      ruleId: f.rule_id,
      title: f.title,
      severity: f.severity,
      state: f.state,
      clauseRef: f.clause_ref,
      detail: f.detail,
      requiredResponse: f.required_response,
      magnitude: parseMagnitude(f.magnitude),
    }));

    // The "run" is the calendar's content: same readings, same id and same bytes.
    const at = latestRow.data?.updated_at ?? engagement.created_at;
    const runId = `calendar-${createHash("sha256").update(stableStringify(schedule.rows.map((r) => [r.ruleId, r.declared, r.evidenced, r.status]))).digest("hex").slice(0, 12)}`;

    const result = await buildBinder({
      generatedAt: at,
      engagement: {
        id: engagement.id,
        clientName: engagement.client_name,
        plantName: engagement.plant_name,
        packId: engagement.pack_id,
        packVersion: engagement.pack_version,
        complianceYear: engagement.compliance_year,
      },
      run: { id: runId, at },
      schedule,
      findings,
      documents,
      signoffs: (signoffRows.data ?? []).map((s) => ({ role: s.role, attestorName: s.attestor_name, statement: s.statement, at: s.created_at, reportHash: s.report_hash })),
      notes: [
        "Readings are those on the calendar ledger that are not rejected or withdrawn, including suggested ones; each is labelled S (sourcing), C (corroboration) or P (pro forma) with its review state.",
      ],
      aggregateNote:
        "The desk review compares each roll-up with the pro forma and does not compute emissions, so there is no aggregate position here. The 2% materiality test is on the Calculation and Findings pages.",
    });

    const sha256 = binderSha256(result.bytes);
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "desk_review.binder_generated",
      entityType: "engagement",
      entityId: engagementId,
      payload: {
        runId,
        sha256,
        contentDigest: result.contentDigest,
        pages: result.pages,
        evidencePages: result.evidencePages,
        notBound: result.notBound.length,
      },
    });

    const filename = `desk-review-binder-${engagement.client_name}-${runId.slice(9, 17)}.pdf`;
    return new Response(result.bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition("attachment", filename),
        "Cache-Control": "no-store",
        "X-Binder-SHA256": sha256,
        "X-Binder-Content-Digest": result.contentDigest,
      },
    });
  } catch (e) {
    return jsonError(e);
  }
}
