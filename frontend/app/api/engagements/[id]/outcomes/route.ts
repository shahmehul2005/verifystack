import { NextResponse } from "next/server";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import {
  OutcomeError,
  assertCanCorrect,
  parseOutcomeInput,
  todayInIndia,
} from "@verifystack/backend/domain/adeetie/outcomes";
import {
  documentInEngagement,
  findOutcome,
  insertOutcome,
  isOutcomeCorrected,
} from "@verifystack/backend/lib/data/adeetieOutcomes";

/**
 * Record an outcome that another party decided or did on an ADEETIE engagement: the
 * committee's decision on the DPR, a loan sanction, a completion notice, a decision on
 * the M&V report, a step in the interest subvention. The firm enters it, with the
 * reference on the letter or the letter attached (ADR 0028).
 *
 * Records are permanent. To correct one, send the new record with `supersedesId`. The
 * stage tracker is not touched: a record does not move a stage or unlock any work.
 *
 * Capability `adeetie.operate` (lead verifier), the same that runs the DPR and M&V passes.
 * The organisation comes from the session, never from the request.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireCapability("adeetie.operate");
    const organizationId = assertOrgId(session.organizationId);
    const { id } = await params;

    const input = parseOutcomeInput(await req.json().catch(() => null), todayInIndia(new Date()));

    const engagement = await getEngagement(id, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    if (engagement.scheme !== "ADEETIE") {
      return NextResponse.json({ ok: false, error: "Outcome records belong to ADEETIE engagements." }, { status: 409 });
    }

    const admin = createServiceClient();
    if (!admin) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    if (input.documentId && !(await documentInEngagement(admin, organizationId, engagement.id, input.documentId))) {
      throw new OutcomeError("The attached letter is not a document of this engagement. Upload it to this engagement first.");
    }
    if (input.supersedesId) {
      const target = await findOutcome(admin, organizationId, engagement.id, input.supersedesId);
      const corrected = target
        ? await isOutcomeCorrected(admin, organizationId, engagement.id, target.id)
        : false;
      assertCanCorrect(target, input, corrected);
    }

    const row = await insertOutcome(admin, {
      organizationId,
      engagementId: engagement.id,
      recordedBy: session.user.id,
      input,
    });

    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "adeetie.outcome_recorded",
      entityType: "adeetie_outcome",
      entityId: row.id,
      payload: {
        engagementId: engagement.id,
        recordType: row.record_type,
        outcome: row.outcome,
        occurredOn: row.occurred_on,
        referenceNo: row.reference_no,
        documentId: row.document_id,
        supersedesId: row.supersedes_id,
      },
    });

    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return jsonError(e);
  }
}
