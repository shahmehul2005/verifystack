"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useSoftReload } from "@/lib/soft-reload";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  EMISSION_CATEGORIES,
  EMISSION_CATEGORY_LABEL,
  FINDING_KINDS,
  FINDING_KIND_LABEL,
  REQUEST_TYPES,
  type EmissionCategory,
  type FindingKind,
  type RequestType,
} from "@verifystack/backend/domain/findings/classify";
import { MIN_REASONS_CHARS, OPINION_LABEL, type OpinionType } from "@verifystack/backend/domain/opinion/opinionOptions";

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string } & Record<string, unknown>> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return res.ok && json.ok ? json : { ok: false, error: json.error ?? `Request failed (${res.status})` };
}

/** The responsible party's reported statement, typed from the E2 form or GHG report. Stored as declared values. */
export function StatementForm({
  engagementId,
  fields,
}: {
  engagementId: string;
  fields: { path: string; label: string; unit: string; value: number | null }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [values, setValues] = useState(Object.fromEntries(fields.map((f) => [f.path, f.value === null ? "" : String(f.value)])));
  const [pending, setPending] = useState(false);
  async function save() {
    setPending(true);
    for (const f of fields) {
      const raw = (values[f.path] ?? "").replace(/,/g, "").trim();
      if (raw === "" || Number(raw) === f.value) continue;
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        toast.error(`${f.label}: not a number`);
        setPending(false);
        return;
      }
      const r = await post("/api/declared", { engagementId, fieldPath: f.path, value: n, unit: f.unit });
      if (!r.ok) {
        toast.error(r.error);
        setPending(false);
        return;
      }
    }
    setPending(false);
    toast.success("Reported statement saved");
    softReload();
  }
  return (
    <div className="space-y-3 text-[13px]">
      <div className="grid gap-3 sm:grid-cols-5">
        {fields.map((f) => (
          <div key={f.path}>
            <Label>{f.label}</Label>
            <Input inputMode="decimal" value={values[f.path] ?? ""} onChange={(e) => setValues({ ...values, [f.path]: e.target.value })} />
          </div>
        ))}
      </div>
      <FieldHint>As the entity reports them. These are compared with the recalculation; they never enter a calculation.</FieldHint>
      <Button size="sm" variant="secondary" onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Saving…" : "Save reported statement"}
      </Button>
    </div>
  );
}

/** A finding's classification. Overrides the rule's default; a magnitude is reported minus best estimate. */
export function ClassifyFinding({
  engagementId,
  findingId,
  initial,
  canEdit,
}: {
  engagementId: string;
  findingId: string;
  initial: { kind: FindingKind; requestType: RequestType; category: EmissionCategory; magnitude: number | null; signed: boolean; corrected: boolean };
  canEdit: boolean;
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [kind, setKind] = useState(initial.kind);
  const [requestType, setRequestType] = useState(initial.requestType);
  const [category, setCategory] = useState(initial.category);
  const [magnitude, setMagnitude] = useState(initial.signed && initial.magnitude !== null ? String(initial.magnitude) : "");
  const [corrected, setCorrected] = useState(initial.corrected);
  const [pending, setPending] = useState(false);
  const isMs = kind === "misstatement";
  async function save() {
    setPending(true);
    const m = magnitude.replace(/,/g, "").trim();
    const r = await post("/api/findings/classify", {
      engagementId,
      findingId,
      kind,
      requestType,
      category,
      magnitudeTco2e: isMs && m !== "" ? Number(m) : null,
      corrected: isMs ? corrected : false,
    });
    setPending(false);
    if (!r.ok) toast.error(r.error);
    else {
      toast.success("Classification saved");
      softReload();
    }
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select aria-label="Kind" value={kind} disabled={!canEdit} onChange={(e) => setKind(e.target.value as FindingKind)} className="w-40">
        {FINDING_KINDS.map((k) => (
          <option key={k} value={k}>
            {FINDING_KIND_LABEL[k]}
          </option>
        ))}
      </Select>
      <Select aria-label="Request" value={requestType} disabled={!canEdit} onChange={(e) => setRequestType(e.target.value as RequestType)} className="w-20">
        {REQUEST_TYPES.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </Select>
      <Select aria-label="Category" value={category} disabled={!canEdit} onChange={(e) => setCategory(e.target.value as EmissionCategory)} className="w-40">
        {EMISSION_CATEGORIES.map((k) => (
          <option key={k} value={k}>
            {EMISSION_CATEGORY_LABEL[k]}
          </option>
        ))}
      </Select>
      {isMs ? (
        <>
          <Input
            aria-label="Signed tCO2e"
            placeholder="± tCO2e"
            title="Reported minus your best estimate. Positive means the statement is overstated."
            value={magnitude}
            disabled={!canEdit}
            onChange={(e) => setMagnitude(e.target.value)}
            className="w-28"
          />
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" checked={corrected} disabled={!canEdit} onChange={(e) => setCorrected(e.target.checked)} />
            corrected
          </label>
        </>
      ) : null}
      {canEdit ? (
        <Button size="sm" variant="secondary" onClick={save} disabled={pending || isRefreshing}>
          Save
        </Button>
      ) : null}
    </div>
  );
}

/** The lead verifier forms the opinion. Types the record does not allow are disabled, with the reason. */
export function OpinionForm({
  engagementId,
  options,
  suggested,
  drafts,
  current,
}: {
  engagementId: string;
  options: { type: OpinionType; allowed: boolean; reason: string | null }[];
  suggested: OpinionType;
  drafts: Record<OpinionType, string>;
  current: { type: OpinionType; reasons: string; conclusion: string } | null;
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const start = current && options.find((o) => o.type === current.type)?.allowed ? current.type : suggested;
  const [type, setType] = useState<OpinionType>(start);
  const [reasons, setReasons] = useState(current?.reasons ?? "");
  const [conclusion, setConclusion] = useState(current?.type === start ? current.conclusion : drafts[start]);
  const [pending, setPending] = useState(false);
  function choose(t: OpinionType) {
    setType(t);
    setConclusion(drafts[t]);
  }
  async function save() {
    setPending(true);
    const r = await post("/api/opinion", { engagementId, opinion: { type, reasons, conclusion } });
    setPending(false);
    if (!r.ok) toast.error(r.error);
    else {
      toast.success(`Opinion v${r.version} recorded`);
      softReload();
    }
  }
  return (
    <div className="space-y-3 text-[13px]">
      <div className="space-y-1.5">
        {options.map((o) => (
          <label key={o.type} className={`flex items-start gap-2 ${o.allowed ? "" : "opacity-60"}`}>
            <input type="radio" name="opinion-type" checked={type === o.type} disabled={!o.allowed} onChange={() => choose(o.type)} className="mt-1" />
            <span>
              <span className="font-medium">{OPINION_LABEL[o.type]}</span>
              {o.type === suggested ? <span className="ml-2 text-xs text-emerald-700">suggested</span> : null}
              {!o.allowed && o.reason ? <span className="block text-xs text-mist-500">{o.reason}</span> : null}
            </span>
          </label>
        ))}
      </div>
      {type !== "unmodified" ? (
        <div>
          <Label>Basis for the opinion (reasons)</Label>
          <Textarea value={reasons} onChange={(e) => setReasons(e.target.value)} className="min-h-20" />
          <FieldHint>At least {MIN_REASONS_CHARS} characters. Name the matters and whether they are pervasive.</FieldHint>
        </div>
      ) : null}
      <div>
        <Label>Conclusion</Label>
        <Textarea value={conclusion} onChange={(e) => setConclusion(e.target.value)} className="min-h-20" />
        <FieldHint>Drafted from the engagement terms; edit as needed.</FieldHint>
      </div>
      <Button onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Recording…" : "Record opinion"}
      </Button>
    </div>
  );
}
