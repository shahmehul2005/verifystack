import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import { ControlTestInputSchema, isKnownControl } from "@verifystack/backend/domain/controls/controls";

const Body = z.object({ engagementId: z.string().uuid(), test: ControlTestInputSchema });

/** Record one test of a data control (Detailed Procedure 6(8)(vii), 6(10)(i); ISO 14064-3 4.5). */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("review.decide");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json({ ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid body" }, { status: 400 });
    }
    const t = parsed.data.test;
    if (!isKnownControl(t.controlKey)) return NextResponse.json({ ok: false, error: "Unknown control." }, { status: 400 });
    const engagement = await getEngagement(parsed.data.engagementId, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });
    if (t.documentIds.length) {
      const { data: docs } = await db
        .from("documents")
        .select("id")
        .eq("engagement_id", engagement.id)
        .eq("organization_id", organizationId)
        .in("id", t.documentIds);
      if ((docs ?? []).length !== new Set(t.documentIds).size) {
        return NextResponse.json({ ok: false, error: "A linked document is not on this engagement." }, { status: 400 });
      }
    }
    const { data: row, error } = await db
      .from("control_tests")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        control_key: t.controlKey,
        description: t.description,
        method: t.method,
        result: t.result,
        note: t.note,
        document_ids: t.documentIds,
        tested_by: session.user.id,
        tested_name: displayNameOf(session.user),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "control.tested",
      entityType: "control_test",
      entityId: row.id,
      payload: { engagementId: engagement.id, control: t.controlKey, method: t.method, result: t.result },
    });
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return jsonError(e);
  }
}
