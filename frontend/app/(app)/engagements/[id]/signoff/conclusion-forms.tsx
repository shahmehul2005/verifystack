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

/**
 * A version of the entity's reported statement, read from its GHG emissions report or E2 form.
 * Version 1 is the initial submission; a later one says why it changed (Detailed Procedure 6(14)(ii)).
 */
export function StatementForm({
  engagementId,
  fields,
  nextVersion,
  sourceRequired,
  documents,
  findings,
}: {
  engagementId: string;
  fields: { key: string; label: string; value: number | null }[];
  nextVersion: number;
  sourceRequired: boolean;
  documents: { id: string; name: string }[];
  findings: { id: string; title: string }[];
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [values, setValues] = useState(Object.fromEntries(fields.map((f) => [f.key, f.value === null ? "" : String(f.value)])));
  const [sourceDocumentId, setSourceDocumentId] = useState("");
  const [sourcePage, setSourcePage] = useState("");
  const [sourceReference, setSourceReference] = useState("");
  const [reason, setReason] = useState("");
  const [findingIds, setFindingIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  async function save() {
    const parsed: Record<string, number | null> = {};
    for (const f of fields) {
      const raw = (values[f.key] ?? "").replace(/,/g, "").trim();
      if (raw === "") {
        parsed[f.key] = null;
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n)) return void toast.error(`${f.label}: not a number`);
      parsed[f.key] = n;
    }
    setPending(true);
    const r = await post("/api/statement", {
      engagementId,
      statement: {
        values: parsed,
        sourceDocumentId: sourceDocumentId || null,
        sourcePage: sourcePage ? Number(sourcePage) : null,
        sourceReference,
        reason,
        findingIds,
      },
    });
    setPending(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(`Statement v${r.version} recorded`);
    softReload();
  }
  return (
    <div className="space-y-3 text-[13px]">
      <div className="grid gap-3 sm:grid-cols-5">
        {fields.map((f) => (
          <div key={f.key}>
            <Label>{f.label}</Label>
            <Input inputMode="decimal" value={values[f.key] ?? ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_6rem_1fr]">
        <Select aria-label="Source document" value={sourceDocumentId} onChange={(e) => setSourceDocumentId(e.target.value)}>
          <option value="">{sourceRequired ? "Choose the entity's document (required)" : "Source document (optional)"}</option>
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Input aria-label="Page" placeholder="Page" inputMode="numeric" value={sourcePage} onChange={(e) => setSourcePage(e.target.value)} />
        <Input aria-label="Where in the document" placeholder="Section or table, e.g. E2 form Part B" value={sourceReference} onChange={(e) => setSourceReference(e.target.value)} />
      </div>
      {nextVersion > 1 ? (
        <>
          <div>
            <Label>Why the entity changed its statement</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-16" placeholder="The clarification or finding that led to the revision (at least 20 characters)." />
          </div>
          {findings.length > 0 ? (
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
          ) : null}
        </>
      ) : null}
      <FieldHint>
        As the entity reports them, from its own document. They are compared with the recalculation and never enter it. Version{" "}
        {nextVersion} {nextVersion === 1 ? "is the initial submission." : "is a revision; earlier versions are kept."}
      </FieldHint>
      <Button size="sm" variant="secondary" onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Saving…" : `Record statement v${nextVersion}`}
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
