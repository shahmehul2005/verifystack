/**
 * Firm credentials (migration 0032, ADR 0033).
 *
 * The accreditation or empanelment a firm holds, recorded by the firm from the letter:
 *
 *   bee_empanelment     An ADEETIE energy audit and M&V are done by an empanelled energy
 *                       auditing agency (Implementation Guidelines 15(b), 15(g)).
 *   acva_accreditation  A CCTS verification is done by an accredited carbon verification
 *                       agency (BEE ACVA accreditation procedure).
 *
 * The product only warns. Opening an ADEETIE engagement without a current empanelment shows
 * a warning and is written into the audit event. Nothing is refused. The record is the
 * firm's statement and is not checked against BEE's published list.
 *
 * Pure: no I/O, and "today" is passed in.
 */

import { z } from "zod";

export const CREDENTIAL_KINDS = ["bee_empanelment", "acva_accreditation"] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

export const CREDENTIAL_LABEL: Record<CredentialKind, string> = {
  bee_empanelment: "BEE empanelment (energy auditing agency)",
  acva_accreditation: "ACVA accreditation (carbon verification agency)",
};

export const CREDENTIAL_SOURCE: Record<CredentialKind, string> = {
  bee_empanelment: "ADEETIE Implementation Guidelines 15(b) and 15(g): audits and M&V by an empanelled agency",
  acva_accreditation: "BEE accreditation procedure for carbon verification agencies (CCTS)",
};

export class CredentialError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CredentialError";
  }
}

function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return t.getUTCFullYear() === Number(m[1]) && t.getUTCMonth() === Number(m[2]) - 1 && t.getUTCDate() === Number(m[3]);
}

const IsoDate = z.string().trim().refine(isRealDate, "Use a real date, YYYY-MM-DD.");
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const CredentialInputSchema = z.object({
  kind: z.enum(CREDENTIAL_KINDS),
  referenceNo: z.string().trim().min(2, "Give the reference number on the letter.").max(100),
  issuer: z.string().trim().min(2, "Say who granted it.").max(200),
  scopeNote: z.preprocess(blankToUndefined, z.string().trim().max(500).optional()),
  validFrom: IsoDate,
  validUntil: z.preprocess(blankToUndefined, IsoDate.optional()),
});
export type CredentialInput = z.infer<typeof CredentialInputSchema>;

/** Validate what a person typed. `today` is an ISO date. */
export function parseCredentialInput(raw: unknown, today: string): CredentialInput {
  const parsed = CredentialInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CredentialError(parsed.error.issues[0]?.message ?? "The credential is not complete.");
  }
  const input = parsed.data;
  if (input.validFrom > today) {
    throw new CredentialError("The validity start is in the future. Record a credential once it is granted.");
  }
  if (input.validUntil && input.validUntil < input.validFrom) {
    throw new CredentialError("The validity end is before its start.");
  }
  return input;
}

export interface CredentialRow {
  id: string;
  kind: string;
  reference_no: string;
  issuer: string;
  valid_from: string;
  valid_until: string | null;
}

export type CredentialStatus =
  | { status: "current"; credential: CredentialRow }
  | { status: "expired"; credential: CredentialRow }
  | { status: "none" };

/**
 * The firm's standing for one kind of credential on a date. Current when any record of that
 * kind is valid on the date: started on or before it, and with no end date or an end on or
 * after it. Otherwise the most recent expired record, if any. A record that starts later
 * does not count for the date.
 */
export function credentialOn(rows: readonly CredentialRow[], kind: CredentialKind, onDate: string): CredentialStatus {
  const ofKind = rows.filter((r) => r.kind === kind && r.valid_from <= onDate);
  const current = ofKind
    .filter((r) => r.valid_until === null || r.valid_until >= onDate)
    .sort((a, b) => (b.valid_until ?? "9999-12-31").localeCompare(a.valid_until ?? "9999-12-31"))[0];
  if (current) return { status: "current", credential: current };
  const expired = [...ofKind].sort((a, b) => (b.valid_until ?? "").localeCompare(a.valid_until ?? ""))[0];
  return expired ? { status: "expired", credential: expired } : { status: "none" };
}

/** The warning for opening an ADEETIE engagement on `onDate`, or null when the firm records a current empanelment. */
export function adeetieCredentialWarning(rows: readonly CredentialRow[], onDate: string): string | null {
  const s = credentialOn(rows, "bee_empanelment", onDate);
  if (s.status === "current") return null;
  if (s.status === "expired") {
    return (
      `The firm's recorded BEE empanelment (${s.credential.reference_no}) ended on ${s.credential.valid_until}. ` +
      "ADEETIE audits and M&V are done by an empanelled agency (IG 15(b), 15(g)). You can still open the " +
      "engagement. A firm admin records a renewal on the Team page."
    );
  }
  return (
    "The firm has no BEE empanelment recorded. ADEETIE audits and M&V are done by an empanelled agency " +
    "(IG 15(b), 15(g)). You can still open the engagement. A firm admin records the empanelment on the Team page."
  );
}

/** What the engagement-created audit event records about the firm's empanelment. */
export function credentialAuditSnapshot(
  rows: readonly CredentialRow[] | null,
  onDate: string
): Record<string, string | null> {
  if (rows === null) return { status: "unavailable" };
  const s = credentialOn(rows, "bee_empanelment", onDate);
  if (s.status === "none") return { status: "none" };
  return {
    status: s.status,
    reference_no: s.credential.reference_no,
    valid_until: s.credential.valid_until,
  };
}
