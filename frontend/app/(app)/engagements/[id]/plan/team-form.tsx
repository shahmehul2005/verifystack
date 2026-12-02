"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { useSoftReload } from "@/lib/soft-reload";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Select } from "@/components/ui/input";
import {
  CREDENTIAL_KINDS,
  CREDENTIAL_LABEL,
  TEAM_ROLES,
  TEAM_ROLE_LABEL,
  type CredentialKind,
  type TeamRole,
} from "@verifystack/backend/domain/team/teamOptions";

interface Credential {
  kind: CredentialKind;
  reference: string;
  validUntil?: string;
  years?: number;
}
interface Member {
  id: string;
  userId?: string;
  name: string;
  role: TeamRole;
  alsoSectorExpert?: boolean;
  external?: boolean;
  agreementReference?: string;
  credentials: Credential[];
}

const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The engagement's verification team. The server checks it against the programme's rules. */
export function TeamForm({
  engagementId,
  initial,
  accounts,
}: {
  engagementId: string;
  initial: { members: Member[]; notes?: string } | null;
  accounts: { userId: string; name: string }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [members, setMembers] = useState<Member[]>(
    initial?.members ?? [{ id: newId(), name: "", role: "lead_verifier", credentials: [] }]
  );
  const [pending, setPending] = useState(false);
  const set = (i: number, patch: Partial<Member>) => setMembers(members.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const setCred = (i: number, k: number, patch: Partial<Credential>) =>
    set(i, { credentials: members[i]!.credentials.map((c, j) => (j === k ? { ...c, ...patch } : c)) });

  async function save() {
    setPending(true);
    const team = {
      members: members
        .filter((m) => m.name.trim())
        .map((m) => ({
          ...m,
          name: m.name.trim(),
          userId: m.userId || undefined,
          agreementReference: m.external ? m.agreementReference?.trim() || undefined : undefined,
          credentials: m.credentials
            .filter((c) => c.reference.trim())
            .map((c) => ({ ...c, validUntil: c.validUntil || undefined, years: c.years === undefined || Number.isNaN(c.years) ? undefined : c.years })),
        })),
    };
    const res = await fetch("/api/team/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engagementId, team }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; version?: number; outcome?: string };
    setPending(false);
    if (!res.ok || !json.ok) return void toast.error(json.error ?? "Could not save the team");
    toast.success(`Team v${json.version} recorded${json.outcome === "complete" ? "" : ", not yet complete"}`);
    softReload();
  }

  return (
    <div className="space-y-4 text-[13px]">
      {members.map((m, i) => (
        <div key={m.id} className="rounded-md border border-mist-200 p-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_14rem_14rem_auto]">
            <Input aria-label="Name" placeholder="Name" value={m.name} onChange={(e) => set(i, { name: e.target.value })} />
            <Select aria-label="Role" value={m.role} onChange={(e) => set(i, { role: e.target.value as TeamRole })}>
              {TEAM_ROLES.map((r) => (
                <option key={r} value={r}>
                  {TEAM_ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Firm account"
              value={m.userId ?? ""}
              onChange={(e) => {
                const acc = accounts.find((a) => a.userId === e.target.value);
                set(i, { userId: e.target.value || undefined, name: m.name || acc?.name || "" });
              }}
            >
              <option value="">No firm account</option>
              {accounts.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Button variant="ghost" size="sm" aria-label="Remove member" onClick={() => setMembers(members.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-4">
            {m.role !== "sector_expert" && m.role !== "independent_reviewer" ? (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={Boolean(m.alsoSectorExpert)} onChange={(e) => set(i, { alsoSectorExpert: e.target.checked })} />
                Also acts as sector expert
              </label>
            ) : null}
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={Boolean(m.external)} onChange={(e) => set(i, { external: e.target.checked })} />
              External
            </label>
            {m.external ? (
              <Input
                aria-label="Written agreement reference"
                placeholder="Written agreement reference"
                value={m.agreementReference ?? ""}
                onChange={(e) => set(i, { agreementReference: e.target.value })}
                className="w-72"
              />
            ) : null}
          </div>
          <div className="mt-2 space-y-1.5">
            {m.credentials.map((c, k) => (
              <div key={k} className="grid gap-2 sm:grid-cols-[16rem_1fr_9rem_6rem_auto]">
                <Select aria-label="Credential" value={c.kind} onChange={(e) => setCred(i, k, { kind: e.target.value as CredentialKind })}>
                  {CREDENTIAL_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {CREDENTIAL_LABEL[kind]}
                    </option>
                  ))}
                </Select>
                <Input aria-label="Reference" placeholder="Certificate number or description" value={c.reference} onChange={(e) => setCred(i, k, { reference: e.target.value })} />
                <Input aria-label="Valid until" type="date" value={c.validUntil ?? ""} onChange={(e) => setCred(i, k, { validUntil: e.target.value })} />
                <Input
                  aria-label="Years"
                  placeholder="Years"
                  inputMode="numeric"
                  value={c.years === undefined ? "" : String(c.years)}
                  onChange={(e) => setCred(i, k, { years: e.target.value === "" ? undefined : Number(e.target.value) })}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Remove credential"
                  onClick={() => set(i, { credentials: m.credentials.filter((_, j) => j !== k) })}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set(i, { credentials: [...m.credentials, { kind: "iso_14064_lead_verifier", reference: "" }] })}
            >
              <Plus /> Credential
            </Button>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => setMembers([...members, { id: newId(), name: "", role: "verifier", credentials: [] }])}>
          <Plus /> Add person
        </Button>
        <Button size="sm" onClick={save} disabled={pending || isRefreshing}>
          {pending ? "Saving…" : "Save team as new version"}
        </Button>
      </div>
      <FieldHint>
        The lead verifier and the independent reviewer sign, so link them to firm accounts. Under CCTS only they can form the opinion,
        review and sign.
      </FieldHint>
    </div>
  );
}
