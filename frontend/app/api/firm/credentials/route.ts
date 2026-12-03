import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCapability, assertOrgId } from "@verifystack/backend/lib/auth/requireRole";
import { jsonError } from "@/lib/api";
import { createServiceClient } from "@verifystack/backend/lib/supabase/admin";
import { auditEvent } from "@verifystack/backend/lib/auth/auditEvent";
import { todayInIndia } from "@verifystack/backend/domain/adeetie/outcomes";
import { CredentialError, parseCredentialInput } from "@verifystack/backend/domain/firm/credentials";
import { deleteCredential, insertCredential } from "@verifystack/backend/lib/data/firmCredentials";
import { isMissingTable } from "@verifystack/backend/lib/data/adeetieOutcomes";

/**
 * The firm's accreditation and empanelment records (migration 0032, ADR 0033).
 *
 * Capability `team.manage` (firm admin), the same that manages members. The organisation
 * comes from the session, never from the request. Each change is an audit event.
 */

function missing(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null;
  return isMissingTable(err) || /firm_credentials/.test(err?.message ?? "");
}

const MISSING =
  "Firm credentials are not available yet. Apply migration 0032_firm_credentials.sql first.";

export async function POST(req: Request) {
  try {
    const session = await requireCapability("team.manage");
    const organizationId = assertOrgId(session.organizationId);
    const input = parseCredentialInput(await req.json().catch(() => null), todayInIndia(new Date()));

    const admin = createServiceClient();
    if (!admin) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    let row;
    try {
      row = await insertCredential(admin, { organizationId, recordedBy: session.user.id, input });
    } catch (e) {
      if (missing(e)) throw new CredentialError(MISSING);
      throw e;
    }

    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "firm.credential_recorded",
      entityType: "firm_credential",
      entityId: row.id,
      payload: {
        kind: row.kind,
        referenceNo: row.reference_no,
        issuer: row.issuer,
        validFrom: row.valid_from,
        validUntil: row.valid_until,
      },
    });
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return jsonError(e);
  }
}

const DeleteBody = z.object({ id: z.string().uuid() });

export async function DELETE(req: Request) {
  try {
    const session = await requireCapability("team.manage");
    const organizationId = assertOrgId(session.organizationId);
    const parsed = DeleteBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });

    const admin = createServiceClient();
    if (!admin) return NextResponse.json({ ok: false, error: "Supabase is not configured" }, { status: 503 });

    let removed;
    try {
      removed = await deleteCredential(admin, organizationId, parsed.data.id);
    } catch (e) {
      if (missing(e)) throw new CredentialError(MISSING);
      throw e;
    }
    if (!removed) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });

    // The removed values are kept in the audit event, so the history survives the row.
    await auditEvent({
      organizationId,
      actorUserId: session.user.id,
      action: "firm.credential_removed",
      entityType: "firm_credential",
      entityId: removed.id,
      payload: {
        kind: removed.kind,
        referenceNo: removed.reference_no,
        issuer: removed.issuer,
        validFrom: removed.valid_from,
        validUntil: removed.valid_until,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError(e);
  }
}
