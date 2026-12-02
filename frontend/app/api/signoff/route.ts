import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServerSupabase } from "@verifystack/backend/lib/supabase/server";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { getEngagement, ensureEngagementStatus } from "@verifystack/backend/lib/data/engagements";
import {
  assertCanSignOff,
  assertMakerChecker,
  canSubmit,
  type OpenFinding,
} from "@verifystack/backend/domain/signoff/guards";
import { loadTechnicalReview } from "@verifystack/backend/lib/data/technicalReview";
import { assertTechnicalReviewAllowsSignoff } from "@verifystack/backend/domain/review/technical";
import { loadAcceptance } from "@verifystack/backend/lib/data/acceptance";
import { assertAcceptanceAllowsSignoff } from "@verifystack/backend/domain/engagements/acceptance";
import { loadConclusion } from "@verifystack/backend/lib/data/conclusion";
import { assertTermsAllowSignoff } from "@verifystack/backend/domain/engagements/terms";
import { assertOpinionAllowsSignoff } from "@verifystack/backend/domain/opinion/opinion";
import { createEsignProvider } from "@verifystack/backend/domain/esign/provider";
import { loadTeam } from "@verifystack/backend/lib/data/team";
import { assertSignerOnTeam } from "@verifystack/backend/domain/team/team";
import { loadCommunications } from "@verifystack/backend/lib/data/communications";
import { assertConductAllowsSignoff } from "@verifystack/backend/domain/communications/communications";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { signoffsForPass } from "@verifystack/backend/domain/adeetie/lifecycle";
import type { AdeetiePhase, MembershipRole } from "@verifystack/backend/lib/supabase/types";

const Body = z.object({
  engagementId: z.string().uuid(),
  attestorName: z.string().min(1).max(200),
  statement: z.string().min(1).max(5000),
  role: z.enum(["lead_verifier", "independent_reviewer"]),
});

export async function POST(req: Request) {
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
    }
    const cap = parsed.data.role === "lead_verifier" ? "signoff.lead" : "signoff.reviewer";
    const session = await requireCapability(cap);
    if (session.role !== parsed.data.role) {
      return NextResponse.json(
        { ok: false, error: "You can only attest in your own role." },
        { status: 403 }
      );
    }
    const organizationId = assertOrgId(session.organizationId);
    const engagement = await getEngagement(parsed.data.engagementId, organizationId);
    if (!engagement) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    const supabase = createServiceClient() ?? (await createServerSupabase());
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });
    }

    const { data: findings } = await supabase
      .from("findings")
      .select("id, severity, state")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId);
    assertCanSignOff((findings ?? []) as OpenFinding[]);

    // A reviewer who asked for changes, or a pack that requires review and has
    // none (or only a stale one), stops sign-off. Same loader the review page uses.
    const review = await loadTechnicalReview(organizationId, engagement);
    assertTechnicalReviewAllowsSignoff(review.state);

    // CCTS: the agency has to have declared impartiality, the contract and the sector scope (ACVA accreditation 5.5, 6.6, 3.5).
    const acceptance = await loadAcceptance(organizationId, engagement);
    assertAcceptanceAllowsSignoff(acceptance.state);
    // CCTS: agreed terms (ISO 14064-3 5.1) and a current opinion (6.3.2, 9). The signature attests that opinion.
    const conclusion = await loadConclusion(organizationId, engagement);
    assertTermsAllowSignoff(conclusion.terms.state);
    assertOpinionAllowsSignoff(conclusion.opinion.state);
    const opinion = conclusion.opinion.state.status === "current" ? conclusion.opinion.latest : null;
    // CCTS: the named team leader and independent reviewer sign (accreditation 5.4; 6(15)); the team was
    // sent to the entity (6(7)) and a site visit was made (6(9)).
    const team = await loadTeam(organizationId, engagement);
    assertSignerOnTeam(team.state, parsed.data.role, session.user.id);
    const conduct = await loadCommunications(organizationId, engagement);
    assertConductAllowsSignoff(conduct.blockers);

    const { data: existing } = await supabase
      .from("signoffs")
      .select("role, attestor_user_id, adeetie_phase")
      .eq("engagement_id", engagement.id);

    const passSignoffs = signoffsForPass(
      existing ?? [],
      engagement.adeetie_phase as AdeetiePhase | null
    );

    assertMakerChecker(
      parsed.data.role as MembershipRole,
      session.user.id,
      passSignoffs
    );

    const { data: latestRun } = await supabase
      .from("calculation_runs")
      .select("input_hash, engine_version, pack_version")
      .eq("engagement_id", engagement.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // The opinion joins the fingerprint only when there is one, so schemes without an opinion keep their fingerprint.
    const fingerprint = createHash("sha256")
      .update(engagement.id)
      .update(latestRun?.input_hash ?? "no-run")
      .update(parsed.data.attestorName);
    if (opinion) fingerprint.update(opinion.content_hash);
    const reportHash = fingerprint.digest("hex");

    const esign = createEsignProvider();
    const attestation = await esign.attest({
      engagementId: engagement.id,
      attestorName: parsed.data.attestorName,
      attestorUserId: session.user.id,
      role: parsed.data.role,
      reportHash,
      statement: parsed.data.statement,
    });

    const { data: row, error } = await supabase
      .from("signoffs")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        role: parsed.data.role,
        attestor_name: parsed.data.attestorName,
        attestor_user_id: session.user.id,
        report_hash: reportHash,
        statement: parsed.data.statement,
        opinion_id: opinion?.id ?? null,
        opinion_hash: opinion?.content_hash ?? null,
        ...(engagement.scheme === "ADEETIE" && engagement.adeetie_phase
          ? { adeetie_phase: engagement.adeetie_phase }
          : {}),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "engagement.signed",
      entityType: "signoff",
      entityId: row.id,
      payload: {
        role: parsed.data.role,
        report_hash: reportHash,
        provider: attestation.provider,
        input_hash: latestRun?.input_hash ?? null,
        opinion_type: opinion?.opinion_type ?? null,
        opinion_hash: opinion?.content_hash ?? null,
      },
    });

    const after = [
      ...passSignoffs,
      { role: parsed.data.role, attestor_user_id: session.user.id },
    ];
    await ensureEngagementStatus({
      organizationId,
      actorUserId: session.user.id,
      engagementId: engagement.id,
      current: engagement.status,
      target: canSubmit(after) ? "submitted" : "signoff",
    });

    return NextResponse.json({ ok: true, signoff: row, attestation });
  } catch (e) {
    return jsonError(e);
  }
}
