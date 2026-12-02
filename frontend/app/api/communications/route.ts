import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import { CommunicationInputSchema } from "@verifystack/backend/domain/communications/communications";

const Body = z.object({ engagementId: z.string().uuid(), communication: CommunicationInputSchema });

/** Record an interaction with the entity (Detailed Procedure 6(7), 6(16)(iii); ISO 14064-3 A.2.10.4). */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("fieldwork.record");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json({ ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid body" }, { status: 400 });
    }
    const c = parsed.data.communication;
    const engagement = await getEngagement(parsed.data.engagementId, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });
    for (const [table, ids] of [
      ["findings", c.findingIds],
      ["documents", c.documentIds],
    ] as const) {
      if (!ids.length) continue;
      const { data } = await db.from(table).select("id").eq("engagement_id", engagement.id).eq("organization_id", organizationId).in("id", ids);
      if ((data ?? []).length !== new Set(ids).size) {
        return NextResponse.json({ ok: false, error: `A linked ${table === "findings" ? "finding" : "document"} is not on this engagement.` }, { status: 400 });
      }
    }
    const { data: row, error } = await db
      .from("engagement_communications")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        kind: c.kind,
        occurred_on: c.occurredOn,
        attendees: c.attendees,
        summary: c.summary,
        reference_version: c.referenceVersion,
        finding_ids: c.findingIds,
        document_ids: c.documentIds,
        recorded_by: session.user.id,
        recorded_name: displayNameOf(session.user),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "communication.recorded",
      entityType: "engagement_communication",
      entityId: row.id,
      payload: { engagementId: engagement.id, kind: c.kind, occurredOn: c.occurredOn },
    });
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return jsonError(e);
  }
}
