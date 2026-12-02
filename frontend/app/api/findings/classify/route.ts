import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import {
  EMISSION_CATEGORIES,
  FINDING_KINDS,
  REQUEST_TYPES,
} from "@verifystack/backend/domain/findings/classify";

const Body = z.object({
  engagementId: z.string().uuid(),
  findingId: z.string().uuid(),
  kind: z.enum(FINDING_KINDS),
  requestType: z.enum(REQUEST_TYPES),
  category: z.enum(EMISSION_CATEGORIES),
  /** Signed tCO2e (reported minus best estimate), or null to use the finding's own magnitude. */
  magnitudeTco2e: z.number().finite().nullable(),
  corrected: z.boolean(),
});

/**
 * Set a finding's classification (ISO 14064-3 5.4.1, 6.3.1). This is a verifier's decision: it
 * overrides the rule's default and is logged. It changes no number; the materiality assessment
 * reads it.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("findings.decide");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
    const b = parsed.data;
    if (b.kind !== "misstatement" && (b.magnitudeTco2e !== null || b.corrected)) {
      return NextResponse.json(
        { ok: false, error: "Only a misstatement carries a tCO2e size or a corrected flag." },
        { status: 400 }
      );
    }
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });
    const { data: before } = await db
      .from("findings")
      .select("id, finding_kind, request_type, emission_category, magnitude_tco2e, corrected")
      .eq("id", b.findingId)
      .eq("engagement_id", b.engagementId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (!before) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    const now = new Date().toISOString();
    const { error } = await db
      .from("findings")
      .update({
        finding_kind: b.kind,
        request_type: b.requestType,
        emission_category: b.category,
        magnitude_tco2e: b.magnitudeTco2e,
        corrected: b.corrected,
        classified_by: session.user.id,
        classified_at: now,
        updated_at: now,
      })
      .eq("id", b.findingId)
      .eq("organization_id", organizationId);
    if (error) throw new Error(error.message);
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "finding.classified",
      entityType: "finding",
      entityId: b.findingId,
      payload: {
        engagementId: b.engagementId,
        before,
        after: { kind: b.kind, requestType: b.requestType, category: b.category, magnitudeTco2e: b.magnitudeTco2e, corrected: b.corrected },
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
