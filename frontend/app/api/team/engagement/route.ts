import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement } from "@verifystack/backend/lib/data/engagements";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { displayNameOf } from "@verifystack/backend/lib/auth/displayName";
import { TeamContentSchema, evaluateTeam, teamContentHash } from "@verifystack/backend/domain/team/team";
import type { Json } from "@verifystack/backend/lib/supabase/types";

const Body = z.object({ engagementId: z.string().uuid(), team: TeamContentSchema });

/**
 * Record the engagement's verification team (ACVA accreditation 5.4; Detailed Procedure 6(7)).
 * Each call is a new immutable version. The outcome is computed here, never taken from the client.
 * Named accounts must belong to this firm.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("plan.manage");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json({ ok: false, error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid body" }, { status: 400 });
    }
    const engagement = await getEngagement(parsed.data.engagementId, organizationId);
    if (!engagement) return NextResponse.json({ ok: false, error: "Engagement not found" }, { status: 404 });
    const db = createServiceClient() ?? (await createServerSupabase());
    if (!db) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    const team = parsed.data.team;
    const userIds = [...new Set(team.members.map((m) => m.userId).filter((u): u is string => Boolean(u)))];
    if (userIds.length) {
      const { data: members } = await db
        .from("memberships")
        .select("user_id")
        .eq("organization_id", organizationId)
        .in("user_id", userIds);
      const known = new Set((members ?? []).map((m) => m.user_id));
      const stranger = userIds.find((u) => !known.has(u));
      if (stranger) return NextResponse.json({ ok: false, error: "A named account is not a member of this firm." }, { status: 400 });
    }

    const result = evaluateTeam(team, engagement.scheme, new Date().toISOString().slice(0, 10));
    const { data: latestRows } = await db
      .from("engagement_teams")
      .select("version")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1);
    const version = (latestRows?.[0]?.version ?? 0) + 1;
    const { data: row, error } = await db
      .from("engagement_teams")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        version,
        content: team as unknown as Json,
        content_hash: teamContentHash(team),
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
      action: "team.recorded",
      entityType: "engagement_team",
      entityId: row.id,
      payload: {
        engagementId: engagement.id,
        version: row.version,
        outcome: row.outcome,
        size: team.members.filter((m) => m.role !== "independent_reviewer").length,
        blockers: result.blockers.map((b) => b.code),
      },
    });
    return NextResponse.json({ ok: true, version: row.version, outcome: row.outcome, blockers: result.blockers });
  } catch (e) {
    return jsonError(e);
  }
}
