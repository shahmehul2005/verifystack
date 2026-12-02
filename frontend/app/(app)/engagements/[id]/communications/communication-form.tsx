"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useSoftReload } from "@/lib/soft-reload";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  COMMUNICATION_BASIS,
  COMMUNICATION_KINDS,
  COMMUNICATION_LABEL,
  type CommunicationKind,
} from "@verifystack/backend/domain/communications/communicationsOptions";

export function CommunicationForm({
  engagementId,
  findings,
  documents,
}: {
  engagementId: string;
  findings: { id: string; title: string }[];
  documents: { id: string; name: string }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [kind, setKind] = useState<CommunicationKind>("opening_meeting");
  const [occurredOn, setOccurredOn] = useState(new Date().toISOString().slice(0, 10));
  const [attendees, setAttendees] = useState("");
  const [summary, setSummary] = useState("");
  const [referenceVersion, setReferenceVersion] = useState("");
  const [findingIds, setFindingIds] = useState<string[]>([]);
  const [documentId, setDocumentId] = useState("");
  const [pending, setPending] = useState(false);
  async function save() {
    setPending(true);
    const res = await fetch("/api/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        engagementId,
        communication: {
          kind,
          occurredOn,
          attendees,
          summary,
          referenceVersion: referenceVersion ? Number(referenceVersion) : null,
          findingIds,
          documentIds: documentId ? [documentId] : [],
        },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    setPending(false);
    if (!res.ok || !json.ok) return void toast.error(json.error ?? "Could not record it");
    toast.success("Recorded");
    setSummary("");
    setFindingIds([]);
    softReload();
  }
  return (
    <div className="space-y-3 text-[13px]">
      <div className="grid gap-2 sm:grid-cols-[18rem_10rem_1fr_7rem]">
        <Select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as CommunicationKind)}>
          {COMMUNICATION_KINDS.map((k) => (
            <option key={k} value={k}>
              {COMMUNICATION_LABEL[k]}
            </option>
          ))}
        </Select>
        <Input aria-label="Date" type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
        <Input aria-label="Attendees" placeholder="Who took part, with roles" value={attendees} onChange={(e) => setAttendees(e.target.value)} />
        <Input aria-label="Plan or team version" placeholder="Version" inputMode="numeric" value={referenceVersion} onChange={(e) => setReferenceVersion(e.target.value)} />
      </div>
      <FieldHint>{COMMUNICATION_BASIS[kind]}</FieldHint>
      <div>
        <Label>Summary or minutes</Label>
        <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} className="min-h-20" placeholder="What was said or sent, and what was agreed." />
      </div>
      {findings.length > 0 ? (
        <div>
          <Label>Findings discussed</Label>
          <div className="grid gap-1 sm:grid-cols-2">
            {findings.map((f) => (
              <label key={f.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={findingIds.includes(f.id)}
                  onChange={(e) => setFindingIds(e.target.checked ? [...findingIds, f.id] : findingIds.filter((x) => x !== f.id))}
                />
                <span className="truncate">{f.title}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
      <Select aria-label="Attached document" value={documentId} onChange={(e) => setDocumentId(e.target.value)} className="max-w-md">
        <option value="">No document</option>
        {documents.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </Select>
      <Button size="sm" onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Saving…" : "Record"}
      </Button>
    </div>
  );
}
