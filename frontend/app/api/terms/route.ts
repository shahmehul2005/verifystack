import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import {
  EngagementTermsSchema,
  evaluateTerms,
  termsContentHash,
} from "@verifystack/backend/domain/engagements/terms";
import type { Json } from "@verifystack/backend/lib/supabase/types";

const Body = z.object({
  engagementId: z.string().uuid(),
  terms: EngagementTermsSchema,
});

/**
 * Record engagement terms (ISO 14064-3 5.1). Each call is a new immutable version. The outcome is
 * computed here against the programme's rules, never taken from the client.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("plan.manage");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json(
        { ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid body" },
        { status: 400 }
      );
    }
    const engagement = await getEngagement(parsed.data.engagementId, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    const terms = parsed.data.terms;
    const result = evaluateTerms(terms, engagement.scheme);
    const { data: latestRows } = await db
      .from("engagement_terms")
      .select("version")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1);
    const version = (latestRows?.[0]?.version ?? 0) + 1;
    const { data: row, error } = await db
      .from("engagement_terms")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        version,
        content: terms as unknown as Json,
        content_hash: termsContentHash(terms),
        outcome: result.outcome,
        recorded_by: session.user.id,
        recorded_name: displayNameOf(session.user),
      })
      .select("id, version, outcome")
      .single();
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ ok: false, error: "Someone recorded a newer version first. Reload and try again." }, { status: 409 });
      }
      throw new Error(error.message);
    }
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "terms.recorded",
      entityType: "engagement_terms",
      entityId: row.id,
      payload: {
        engagementId: engagement.id,
        version: row.version,
        outcome: row.outcome,
        levelOfAssurance: terms.levelOfAssurance,
        materialityPct: terms.materiality.quantitativePct,
        blockers: result.blockers.map((b) => b.code),
      },
    });
    return NextResponse.json({ ok: true, version: row.version, outcome: row.outcome, blockers: result.blockers });
  } catch (e) {
    return jsonError(e);
  }
}
