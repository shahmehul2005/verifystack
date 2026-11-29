"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FileText, Undo2, X } from "lucide-react";
import { useSoftReload } from "@/lib/soft-reload";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  AFFIRMATIVE_OUTCOME,
  OUTCOMES_BY_TYPE,
  OUTCOME_ISSUER_HINT,
  OUTCOME_LABEL,
  OUTCOME_SOURCE,
  OUTCOME_TYPES,
  OUTCOME_TYPE_LABEL,
  type OutcomeType,
} from "@verifystack/backend/domain/adeetie/outcomeTypes";

export interface OutcomeRecordView {
  id: string;
  recordType: OutcomeType;
  outcome: string;
  occurredOn: string;
  issuer: string;
  referenceNo: string | null;
  documentId: string | null;
  /** File name of the attached letter, when it can be found. */
  documentName: string | null;
  amountInr: number | null;
  ratePct: number | null;
  periodLabel: string | null;
  note: string | null;
  supersedesId: string | null;
  /** The record that replaces this one, when there is one. */
  correctedById: string | null;
  recordedAt: string;
}

export interface LetterOption {
  id: string;
  filename: string;
}

function tone(outcome: string, type: OutcomeType): BadgeTone {
  if (outcome === AFFIRMATIVE_OUTCOME[type]) return "ok";
  if (["rejected", "declined", "claim_rejected"].includes(outcome)) return "block";
  if (["changes_requested", "returned"].includes(outcome)) return "draft";
  return "ink";
}

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function money(n: number | null): string | null {
  return n === null ? null : rupees.format(n);
}

export function OutcomesPanel({
  engagementId,
  records,
  letters,
  canRecord,
  missingTable,
}: {
  engagementId: string;
  records: OutcomeRecordView[];
  letters: LetterOption[];
  canRecord: boolean;
  missingTable: boolean;
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [busy, setBusy] = useState(false);
  const [recordType, setRecordType] = useState<OutcomeType | "">("");
  const [outcome, setOutcome] = useState("");
  const [occurredOn, setOccurredOn] = useState("");
  const [issuer, setIssuer] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [amountInr, setAmountInr] = useState("");
  const [ratePct, setRatePct] = useState("");
  const [periodLabel, setPeriodLabel] = useState("");
  const [note, setNote] = useState("");
  const [correcting, setCorrecting] = useState<OutcomeRecordView | null>(null);

  const type = recordType === "" ? null : recordType;
  const showAmount = type === "loan_sanction" || type === "subvention_claim";
  const showRate = type === "loan_sanction";
  const showPeriod = type === "subvention_claim" && outcome !== "commencement_directed";

  function reset() {
    setRecordType("");
    setOutcome("");
    setOccurredOn("");
    setIssuer("");
    setReferenceNo("");
    setDocumentId("");
    setAmountInr("");
    setRatePct("");
    setPeriodLabel("");
    setNote("");
    setCorrecting(null);
  }

  function startCorrection(r: OutcomeRecordView) {
    setCorrecting(r);
    setRecordType(r.recordType);
    // Start from the record being corrected, so only what was wrong has to change.
    setOutcome(r.outcome);
    setOccurredOn(r.occurredOn);
    setIssuer(r.issuer);
    setReferenceNo(r.referenceNo ?? "");
    setDocumentId(r.documentId ?? "");
    setAmountInr(r.amountInr === null ? "" : String(r.amountInr));
    setRatePct(r.ratePct === null ? "" : String(r.ratePct));
    setPeriodLabel(r.periodLabel ?? "");
    setNote("");
    document.getElementById("outcome-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function toNumber(s: string): number | undefined {
    const t = s.replace(/,/g, "").trim();
    return t === "" ? undefined : Number(t);
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/engagements/${engagementId}/outcomes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordType,
          outcome,
          occurredOn,
          issuer,
          referenceNo,
          documentId,
          amountInr: showAmount ? toNumber(amountInr) : undefined,
          ratePct: showRate ? toNumber(ratePct) : undefined,
          periodLabel: showPeriod ? periodLabel : undefined,
          note,
          supersedesId: correcting?.id,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        toast.error(json?.error ?? "The record could not be saved");
        return;
      }
      toast.success(correcting ? "Correction recorded" : "Record saved");
      reset();
      softReload();
    } finally {
      setBusy(false);
    }
  }

  const ready = type !== null && outcome !== "" && occurredOn !== "" && issuer.trim().length >= 2;

  return (
    <Card className="mb-6">
      <CardHeader
        title="Outcomes decided by others"
        description="What the committee, the lender, BEE or the enterprise decided or did, with the reference on the letter or the letter itself. Records are permanent; a mistake is fixed by a correction."
      />
      <CardBody className="space-y-5">
        <Alert tone="info">
          Recording an outcome does not move the stage or unlock any work. It is the firm&apos;s note of what another
          party decided, not a check that the decision was right.
        </Alert>

        {missingTable ? (
          <Alert tone="warn" title="Database update needed">
            Run <span className="font-mono">backend/supabase/migrations/0031_adeetie_outcome_records.sql</span> in the
            Supabase SQL editor. Outcome records need that table.
          </Alert>
        ) : null}

        {records.length === 0 && !missingTable ? (
          <p className="text-[13px] text-mist-600">Nothing has been recorded yet.</p>
        ) : null}

        {records.length > 0 ? (
          <ul className="space-y-2">
            {records.map((r) => {
              const replaced = r.correctedById !== null;
              return (
                <li
                  key={r.id}
                  className={`rounded-lg border px-4 py-3 ${replaced ? "border-mist-100 bg-mist-50/60 opacity-70" : "border-mist-200 bg-white"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-mist-900">{OUTCOME_TYPE_LABEL[r.recordType]}</span>
                    <Badge tone={tone(r.outcome, r.recordType)} dot>
                      {OUTCOME_LABEL[r.outcome] ?? r.outcome}
                    </Badge>
                    {replaced ? <Badge tone="neutral">Replaced by a correction</Badge> : null}
                    {r.supersedesId ? <Badge tone="draft">Correction</Badge> : null}
                    <span className="ml-auto text-xs text-mist-500">Dated {r.occurredOn}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-mist-700">
                    {r.issuer}
                    {r.referenceNo ? <> · ref <span className="font-mono">{r.referenceNo}</span></> : null}
                    {r.periodLabel ? <> · {r.periodLabel}</> : null}
                    {money(r.amountInr) ? <> · {money(r.amountInr)}</> : null}
                    {r.ratePct !== null ? <> · {r.ratePct}% a year</> : null}
                  </p>
                  {r.documentId ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-mist-600">
                      <FileText aria-hidden className="size-3.5" />
                      {r.documentName ?? "Attached letter"}
                    </p>
                  ) : null}
                  {r.note ? <p className="mt-1 text-xs text-mist-600">{r.note}</p> : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-mist-500">
                    <span>Entered {r.recordedAt}</span>
                    {canRecord && !replaced && !missingTable ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline disabled:opacity-50"
                        disabled={busy || isRefreshing}
                        onClick={() => startCorrection(r)}
                      >
                        <Undo2 aria-hidden className="size-3" />
                        Correct this record
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}

        {canRecord && !missingTable ? (
          <div id="outcome-form" className="space-y-4 border-t border-mist-100 pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-mist-900">
                {correcting ? "Correct a record" : "Record an outcome"}
              </h3>
              {correcting ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs text-mist-600 hover:underline"
                  onClick={reset}
                >
                  <X aria-hidden className="size-3" />
                  Cancel the correction
                </button>
              ) : null}
            </div>
            {correcting ? (
              <Alert tone="warn">
                This adds a new record that replaces the one dated {correcting.occurredOn}. The earlier one stays on
                file, marked as replaced. Say why below.
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="outcome-type">What kind of record</Label>
                <Select
                  id="outcome-type"
                  value={recordType}
                  disabled={correcting !== null || busy}
                  onChange={(e) => {
                    setRecordType(e.target.value as OutcomeType | "");
                    setOutcome("");
                  }}
                >
                  <option value="">Choose</option>
                  {OUTCOME_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {OUTCOME_TYPE_LABEL[t]}
                    </option>
                  ))}
                </Select>
                {type ? <FieldHint>Guidelines: {OUTCOME_SOURCE[type]}</FieldHint> : null}
              </div>
              <div>
                <Label htmlFor="outcome-result">Outcome</Label>
                <Select
                  id="outcome-result"
                  value={outcome}
                  disabled={!type || busy}
                  onChange={(e) => setOutcome(e.target.value)}
                >
                  <option value="">Choose</option>
                  {type
                    ? OUTCOMES_BY_TYPE[type].map((o) => (
                        <option key={o} value={o}>
                          {OUTCOME_LABEL[o] ?? o}
                        </option>
                      ))
                    : null}
                </Select>
              </div>
              <div>
                <Label htmlFor="outcome-date">Date on the document</Label>
                <Input
                  id="outcome-date"
                  type="date"
                  value={occurredOn}
                  disabled={busy}
                  onChange={(e) => setOccurredOn(e.target.value)}
                />
                <FieldHint>The date printed on the letter, not today&apos;s date.</FieldHint>
              </div>
              <div>
                <Label htmlFor="outcome-issuer">Who decided or did it</Label>
                <Input
                  id="outcome-issuer"
                  value={issuer}
                  maxLength={200}
                  disabled={busy}
                  placeholder={type ? OUTCOME_ISSUER_HINT[type] : ""}
                  onChange={(e) => setIssuer(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="outcome-ref">Reference on the letter</Label>
                <Input
                  id="outcome-ref"
                  value={referenceNo}
                  maxLength={100}
                  disabled={busy}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="outcome-letter">Letter</Label>
                <Select id="outcome-letter" value={documentId} disabled={busy} onChange={(e) => setDocumentId(e.target.value)}>
                  <option value="">No letter attached</option>
                  {letters.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.filename}
                    </option>
                  ))}
                </Select>
                <FieldHint>Upload the letter to this engagement first, then choose it here.</FieldHint>
              </div>
              {showAmount ? (
                <div>
                  <Label htmlFor="outcome-amount">
                    {type === "loan_sanction" ? "Sanctioned amount (₹)" : "Amount claimed or released (₹)"}
                  </Label>
                  <Input
                    id="outcome-amount"
                    inputMode="decimal"
                    value={amountInr}
                    disabled={busy}
                    onChange={(e) => setAmountInr(e.target.value)}
                  />
                </div>
              ) : null}
              {showRate ? (
                <div>
                  <Label htmlFor="outcome-rate">Sanctioned interest rate (% a year)</Label>
                  <Input
                    id="outcome-rate"
                    inputMode="decimal"
                    value={ratePct}
                    disabled={busy}
                    onChange={(e) => setRatePct(e.target.value)}
                  />
                </div>
              ) : null}
              {showPeriod ? (
                <div>
                  <Label htmlFor="outcome-period">Period the claim covers</Label>
                  <Input
                    id="outcome-period"
                    value={periodLabel}
                    maxLength={40}
                    placeholder="Q3 FY2027-28"
                    disabled={busy}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <div>
              <Label htmlFor="outcome-note">{correcting ? "Why this corrects the earlier record" : "Note (optional)"}</Label>
              <Textarea
                id="outcome-note"
                value={note}
                maxLength={1000}
                disabled={busy}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <FieldHint>
              A record needs the reference printed on the letter, the letter attached, or both.
            </FieldHint>
            <Button
              size="sm"
              disabled={busy || isRefreshing || !ready || (correcting !== null && note.trim().length < 5)}
              onClick={() => void save()}
            >
              {busy ? "Saving…" : correcting ? "Record the correction" : "Save record"}
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
