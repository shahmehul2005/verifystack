"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FieldHint, Input, Label, Select } from "@/components/ui/input";
import {
  CREDENTIAL_KINDS,
  CREDENTIAL_LABEL,
  CREDENTIAL_SOURCE,
  type CredentialKind,
} from "@verifystack/backend/domain/firm/credentials";

export interface CredentialView {
  id: string;
  kind: CredentialKind;
  referenceNo: string;
  issuer: string;
  scopeNote: string | null;
  validFrom: string;
  validUntil: string | null;
  /** "current", "expired" or "future" on today's date. */
  standing: "current" | "expired" | "future";
}

const STANDING: Record<CredentialView["standing"], { label: string; tone: "ok" | "block" | "draft" }> = {
  current: { label: "Current", tone: "ok" },
  expired: { label: "Expired", tone: "block" },
  future: { label: "Not yet valid", tone: "draft" },
};

export function CredentialsCard({
  credentials,
  canManage,
  missingTable,
}: {
  credentials: CredentialView[];
  canManage: boolean;
  missingTable: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<CredentialKind>("bee_empanelment");
  const [referenceNo, setReferenceNo] = useState("");
  const [issuer, setIssuer] = useState("Bureau of Energy Efficiency");
  const [scopeNote, setScopeNote] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");

  async function send(method: "POST" | "DELETE", body: unknown, done: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/firm/credentials", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        toast.error(json?.error ?? "That did not work");
        return false;
      }
      toast.success(done);
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const ok = await send(
      "POST",
      { kind, referenceNo, issuer, scopeNote, validFrom, validUntil },
      "Credential recorded"
    );
    if (ok) {
      setReferenceNo("");
      setScopeNote("");
      setValidFrom("");
      setValidUntil("");
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader
        title="Firm credentials"
        description="The empanelment or accreditation your firm holds, as printed on the letter. Opening an ADEETIE engagement without a current BEE empanelment shows a warning. It never blocks work, and it is not checked against BEE's list."
      />
      <CardBody className="space-y-4">
        {missingTable ? (
          <Alert tone="warn" title="Database update needed">
            Run <span className="font-mono">backend/supabase/migrations/0032_firm_credentials.sql</span> in the
            Supabase SQL editor to record firm credentials.
          </Alert>
        ) : null}

        {credentials.length === 0 && !missingTable ? (
          <p className="text-[13px] text-mist-600">No credential recorded yet.</p>
        ) : null}

        {credentials.length > 0 ? (
          <ul className="divide-y divide-mist-100 rounded-md border border-mist-200">
            {credentials.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-mist-900">{CREDENTIAL_LABEL[c.kind]}</span>
                    <Badge tone={STANDING[c.standing].tone}>{STANDING[c.standing].label}</Badge>
                  </div>
                  <p className="mt-0.5 text-mist-700">
                    <span className="font-mono">{c.referenceNo}</span> · {c.issuer} · valid {c.validFrom} to{" "}
                    {c.validUntil ?? "no end date stated"}
                  </p>
                  {c.scopeNote ? <p className="mt-0.5 text-xs text-mist-500">Scope: {c.scopeNote}</p> : null}
                </div>
                {canManage ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void send("DELETE", { id: c.id }, "Credential removed")}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {canManage && !missingTable ? (
          <div className="grid gap-3 border-t border-mist-100 pt-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="cred-kind">Credential</Label>
              <Select id="cred-kind" value={kind} onChange={(e) => setKind(e.target.value as CredentialKind)}>
                {CREDENTIAL_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {CREDENTIAL_LABEL[k]}
                  </option>
                ))}
              </Select>
              <FieldHint>{CREDENTIAL_SOURCE[kind]}</FieldHint>
            </div>
            <div>
              <Label htmlFor="cred-ref">Reference number</Label>
              <Input id="cred-ref" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} maxLength={100} />
            </div>
            <div>
              <Label htmlFor="cred-issuer">Granted by</Label>
              <Input id="cred-issuer" value={issuer} onChange={(e) => setIssuer(e.target.value)} maxLength={200} />
            </div>
            <div>
              <Label htmlFor="cred-scope">Scope (optional)</Label>
              <Input
                id="cred-scope"
                value={scopeNote}
                onChange={(e) => setScopeNote(e.target.value)}
                maxLength={500}
                placeholder="Sectors or clusters it covers"
              />
            </div>
            <div>
              <Label htmlFor="cred-from">Valid from</Label>
              <Input id="cred-from" type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="cred-until">Valid until (optional)</Label>
              <Input id="cred-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              <FieldHint>Leave blank when the letter states no end date.</FieldHint>
            </div>
            <div className="sm:col-span-2">
              <Button disabled={busy || !referenceNo.trim() || !validFrom} onClick={() => void add()}>
                Record credential
              </Button>
            </div>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
