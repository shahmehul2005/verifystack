"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useSoftReload } from "@/lib/soft-reload";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  CONTROL_METHODS,
  CONTROL_METHOD_LABEL,
  CONTROL_RESULTS,
  CONTROL_RESULT_LABEL,
  SAMPLE_RESULTS,
  SAMPLE_RESULT_LABEL,
  SAMPLE_TEST_LABEL,
  SAMPLE_TEST_TYPES,
  type ControlMethod,
  type ControlResult,
  type SampleResult,
  type SampleTestType,
} from "@verifystack/backend/domain/controls/controlsOptions";

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return res.ok && json.ok ? json : { ok: false, error: json.error ?? `Request failed (${res.status})` };
}

const num = (s: string): number | null => {
  const t = s.replace(/,/g, "").trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

export function ControlTestForm({
  engagementId,
  controlKey,
  documents,
}: {
  engagementId: string;
  controlKey: string;
  documents: { id: string; name: string }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [description, setDescription] = useState("");
  const [method, setMethod] = useState<ControlMethod>("walkthrough");
  const [result, setResult] = useState<ControlResult>("effective");
  const [note, setNote] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [pending, setPending] = useState(false);
  async function save() {
    setPending(true);
    const r = await post("/api/controls", {
      engagementId,
      test: { controlKey, description, method, result, note, documentIds: documentId ? [documentId] : [] },
    });
    setPending(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Control test recorded");
    setDescription("");
    setNote("");
    softReload();
  }
  return (
    <div className="mt-2 space-y-2 text-[13px]">
      <Textarea aria-label="What was tested" placeholder="What you did and what you looked at (at least 10 characters)" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-14" />
      <div className="grid gap-2 sm:grid-cols-[12rem_12rem_1fr]">
        <Select aria-label="Method" value={method} onChange={(e) => setMethod(e.target.value as ControlMethod)}>
          {CONTROL_METHODS.map((m) => (
            <option key={m} value={m}>
              {CONTROL_METHOD_LABEL[m]}
            </option>
          ))}
        </Select>
        <Select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value as ControlResult)}>
          {CONTROL_RESULTS.map((m) => (
            <option key={m} value={m}>
              {CONTROL_RESULT_LABEL[m]}
            </option>
          ))}
        </Select>
        <Select aria-label="Evidence document" value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
          <option value="">No document</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </div>
      <Input aria-label="Note" placeholder={result === "deviation" ? "Describe the deviation (required)" : "Note (optional)"} value={note} onChange={(e) => setNote(e.target.value)} />
      <Button size="sm" variant="secondary" onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Saving…" : "Record test"}
      </Button>
    </div>
  );
}

export function SampleTestForm({
  engagementId,
  sources,
  documents,
}: {
  engagementId: string;
  sources: { streamId: string; label: string }[];
  documents: { id: string; name: string }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [streamId, setStreamId] = useState(sources[0]?.streamId ?? "");
  const [itemRef, setItemRef] = useState("");
  const [testType, setTestType] = useState<SampleTestType>("vouching");
  const [reported, setReported] = useState("");
  const [verified, setVerified] = useState("");
  const [unit, setUnit] = useState("");
  const [result, setResult] = useState<SampleResult>("agrees");
  const [documentId, setDocumentId] = useState("");
  const [page, setPage] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  async function save() {
    setPending(true);
    const r = await post("/api/samples", {
      engagementId,
      streamId,
      itemRef,
      testType,
      reportedValue: num(reported),
      verifiedValue: num(verified),
      unit,
      result,
      documentId: documentId || null,
      page: num(page),
      note,
    });
    setPending(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Sample test recorded");
    setItemRef("");
    setReported("");
    setVerified("");
    setNote("");
    softReload();
  }
  return (
    <div className="space-y-2 text-[13px]">
      <div className="grid gap-2 sm:grid-cols-[14rem_1fr_16rem]">
        <Select aria-label="Source" value={streamId} onChange={(e) => setStreamId(e.target.value)}>
          {sources.map((s) => (
            <option key={s.streamId} value={s.streamId}>
              {s.label}
            </option>
          ))}
        </Select>
        <Input aria-label="Record" placeholder="Which record (e.g. invoice 4471, DPR 2025-08-14)" value={itemRef} onChange={(e) => setItemRef(e.target.value)} />
        <Select aria-label="Test" value={testType} onChange={(e) => setTestType(e.target.value as SampleTestType)}>
          {SAMPLE_TEST_TYPES.map((t) => (
            <option key={t} value={t}>
              {SAMPLE_TEST_LABEL[t]}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-2 sm:grid-cols-[9rem_9rem_6rem_12rem_1fr_5rem]">
        <Input aria-label="Reported value" placeholder="Reported" inputMode="decimal" value={reported} onChange={(e) => setReported(e.target.value)} />
        <Input aria-label="Verified value" placeholder="Verified" inputMode="decimal" value={verified} onChange={(e) => setVerified(e.target.value)} />
        <Input aria-label="Unit" placeholder="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
        <Select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value as SampleResult)}>
          {SAMPLE_RESULTS.map((t) => (
            <option key={t} value={t}>
              {SAMPLE_RESULT_LABEL[t]}
            </option>
          ))}
        </Select>
        <Select aria-label="Source document" value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
          <option value="">No document</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Input aria-label="Page" placeholder="Page" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} />
      </div>
      <div>
        <Label>Note</Label>
        <Input value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <Button size="sm" onClick={save} disabled={pending || isRefreshing || !streamId}>
        {pending ? "Saving…" : "Record sample test"}
      </Button>
    </div>
  );
}
