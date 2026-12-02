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
  StatementVersionInputSchema,
  assertStatementVersionAllowed,
  statementContentHash,
} from "@verifystack/backend/domain/statement/reported";
import type { Json } from "@verifystack/backend/lib/supabase/types";

const Body = z.object({ engagementId: z.string().uuid(), statement: StatementVersionInputSchema });

/**
 * Record a version of the entity's reported GHG statement. Version 1 is the initial submission; a
 * later version needs a reason (Detailed Procedure 6(14)(ii)). The figures are the entity's, read
 * from its document; they are compared with the recalculation and never enter it.
 */
export async function POST(req: Request) {
  try {
    const session = await requireCapability("documents.upload");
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

    const input = parsed.data.statement;
    if (input.sourceDocumentId) {
      const { data: doc } = await db
        .from("documents")
        .select("id")
        .eq("id", input.sourceDocumentId)
        .eq("engagement_id", engagement.id)
        .eq("organization_id", organizationId)
        .maybeSingle();
      if (!doc) return NextResponse.json({ ok: false, error: "The source document is not on this engagement." }, { status: 400 });
    }
    if (input.findingIds.length) {
      const { data: found } = await db
        .from("findings")
        .select("id")
        .eq("engagement_id", engagement.id)
        .eq("organization_id", organizationId)
        .in("id", input.findingIds);
      if ((found ?? []).length !== new Set(input.findingIds).size) {
        return NextResponse.json({ ok: false, error: "A named finding is not on this engagement." }, { status: 400 });
      }
    }

    const { data: latestRows } = await db
      .from("reported_statements")
      .select("version")
      .eq("engagement_id", engagement.id)
      .eq("organization_id", organizationId)
      .order("version", { ascending: false })
      .limit(1);
    const version = (latestRows?.[0]?.version ?? 0) + 1;
    assertStatementVersionAllowed(input, { scheme: engagement.scheme, nextVersion: version });

    const { data: row, error } = await db
      .from("reported_statements")
      .insert({
        organization_id: organizationId,
        engagement_id: engagement.id,
        version,
        values: input.values as unknown as Json,
        source_document_id: input.sourceDocumentId,
        source_page: input.sourcePage,
        source_reference: input.sourceReference,
        reason: input.reason,
        finding_ids: input.findingIds,
        content_hash: statementContentHash(input),
        recorded_by: session.user.id,
        recorded_name: displayNameOf(session.user),
      })
      .select("id, version")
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
      action: "statement.recorded",
      entityType: "reported_statement",
      entityId: row.id,
      payload: { engagementId: engagement.id, version: row.version, sourceDocumentId: input.sourceDocumentId, findingIds: input.findingIds },
    });
    return NextResponse.json({ ok: true, version: row.version });
  } catch (e) {
    return jsonError(e);
  }
}
