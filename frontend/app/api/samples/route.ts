import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import { SAMPLE_RESULTS, SAMPLE_TEST_TYPES } from "@verifystack/backend/domain/controls/controls";
import { PlanContentSchema } from "@verifystack/backend/domain/planning/plan";

const Body = z
  .object({
    engagementId: z.string().uuid(),
    streamId: z.string().min(1).max(80),
    itemRef: z.string().trim().min(1).max(200),
    testType: z.enum(SAMPLE_TEST_TYPES),
    reportedValue: z.number().finite().nullable(),
    verifiedValue: z.number().finite().nullable(),
    unit: z.string().trim().max(30),
    result: z.enum(SAMPLE_RESULTS),
    documentId: z.string().uuid().nullable(),
    page: z.number().int().positive().nullable(),
    note: z.string().trim().max(2000),
  })
  .refine((b) => b.result !== "differs" || (b.reportedValue !== null && b.verifiedValue !== null), {
    message: "A difference needs both the reported and the verified value.",
  })
  .refine((b) => b.result !== "agrees" || b.reportedValue === null || b.verifiedValue === null || b.reportedValue === b.verifiedValue, {
    message: "The values differ, so the result is 'differs'.",
  });

/**
 * Record the test of one sampled record (Detailed Procedure 6(8)(v); ISO 14064-3 4.4.3, A.2.6.2).
 * The stream must be one the approved plan samples. Projection to the source is computed later, in code.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("review.decide");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid body" }, { status: 400 });
    }
    const b = parsed.data;
    const engagement = await getEngagement(b.engagementId, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    const { data: plans } = await db
      .from("verification_plans")
      .select("content")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .order("version", { ascending: false })
      .limit(1);
    const plan = plans?.[0] ? PlanContentSchema.safeParse(plans[0].content) : null;
    if (!plan?.success || !(plan.data.sources ?? []).some((s) => s.streamId === b.streamId)) {
      return NextResponse.json({ ok: false, error: "The approved plan does not sample this source. Add it to the plan first." }, { status: 422 });
    }
    if (b.documentId) {
      const { data: doc } = await db
        .from("documents")
        .select("id")
        .eq("id", b.documentId)
        .eq("engagement_id", engagement.id)
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!doc) return NextResponse.json({ ok: false, error: "The document is not on this engagement." }, { status: 400 });
    }
    const { data: row, error } = await db
      .from("sample_tests")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        stream_id: b.streamId,
        item_ref: b.itemRef,
        test_type: b.testType,
        reported_value: b.reportedValue,
        verified_value: b.verifiedValue,
        unit: b.unit,
        result: b.result,
        document_id: b.documentId,
        page: b.page,
        note: b.note,
        tested_by: session.user.id,
        tested_name: displayNameOf(session.user),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "sample.tested",
      entityType: "sample_test",
      entityId: row.id,
      payload: { engagementId: engagement.id, streamId: b.streamId, itemRef: b.itemRef, testType: b.testType, result: b.result },
    });
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return jsonError(e);
  }
}
