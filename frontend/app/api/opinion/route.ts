import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import { loadConclusion } from "@verifystack/backend/lib/data/conclusion";
import { assertTermsAllowSignoff } from "@verifystack/backend/domain/engagements/terms";
import { loadTeam } from "@verifystack/backend/lib/data/team";
import { assertSignerOnTeam } from "@verifystack/backend/domain/team/team";
import {
  OpinionSchema,
  assertOpinionAllowed,
  opinionContentHash,
} from "@verifystack/backend/domain/opinion/opinion";
import type { Json } from "@verifystack/backend/lib/supabase/types";

const Body = z.object({ engagementId: z.string().uuid(), opinion: OpinionSchema });

/**
 * Record the verification opinion (ISO 14064-3 6.3.2, 9). The lead verifier forms it. The
 * assessment is recomputed here, never taken from the client, and stored with its hash so a later
 * change makes the opinion stale.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("signoff.lead");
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
    const conclusion = await loadConclusion(organizationId, engagement);
    assertTermsAllowSignoff(conclusion.terms.state);
    // CCTS: the opinion is the named team leader's (accreditation 5.4).
    assertSignerOnTeam((await loadTeam(organizationId, engagement)).state, "lead_verifier", session.user.id);
    assertOpinionAllowed(parsed.data.opinion, conclusion.guidance);

    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });
    const version = (conclusion.opinion.latest?.version ?? 0) + 1;
    const op = parsed.data.opinion;
    const { data: row, error } = await db
      .from("opinions")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        version,
        opinion_type: op.type,
        reasons: op.reasons,
        conclusion: op.conclusion,
        assessment: conclusion.assessment as unknown as Json,
        assessment_hash: conclusion.assessmentHash,
        content_hash: opinionContentHash(op, conclusion.assessmentHash),
        recorded_by: session.user.id,
        recorded_name: displayNameOf(session.user),
      })
      .select("id, version, opinion_type")
      .single();
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ ok: false, error: "Someone recorded a newer opinion first. Reload and try again." }, { status: 409 });
      }
      throw new Error(error.message);
    }
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "opinion.recorded",
      entityType: "opinion",
      entityId: row.id,
      payload: {
        engagementId: engagement.id,
        version: row.version,
        type: row.opinion_type,
        suggested: conclusion.guidance.suggested,
        assessmentHash: conclusion.assessmentHash,
        quantitativeExceeded: conclusion.assessment.quantitativeExceeded,
      },
    });
    return NextResponse.json({ ok: true, version: row.version, type: row.opinion_type });
  } catch (e) {
    return jsonError(e);
  }
}
