"use client";

import { useSoftReload } from "@/lib/soft-reload";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { CONTROL_CATALOGUE } from "@verifystack/backend/domain/controls/controlsOptions";

type Rating = "low" | "medium" | "high";

export interface SourceDraft {
  streamId: string;
  label: string;
  expectedSharePct?: number;
  inherentRisk: Rating;
  controlRisk: Rating;
  rationale: string;
  population: { description: string; count: number };
  selection: "random" | "judgemental";
  selectionReason?: string;
  sampleSizeOverride?: { size: number; reason: string };
}

export interface FactorDef {
  key: string;
  label: string;
  prompt: string;
}

export interface PlanDraft {
  factors: { key: string; rating: Rating; rationale: string }[];
  sampleRateOverride?: { rate: number; reason: string };
  siteVisitWaiverReason?: string;
  visits: { id: string; plannedFor: string; location: string; scope: string; assignedTo?: string }[];
  notes?: string;
  sources?: SourceDraft[];
  activities?: { id: string; description: string; streamId?: string; assignee?: string; plannedFor?: string }[];
  interviews?: { id: string; role: string; topic: string; plannedFor?: string }[];
  controlsToTest?: string[];
  revisionReason?: string;
}

const rid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * Edit the verification plan. The assessment (overall risk, sampling rate, site
 * visit recommendation) is computed on the server from what is saved, so what
 * the page shows above this form is always the stored plan, not a client guess.
 */
export function PlanEditor({
  engagementId,
  defs,
  initial,
  latestStatus,
  canApprove,
  siteVisitMandatory = false,
  streams = [],
  priorApproved = false,
}: {
  engagementId: string;
  defs: FactorDef[];
  initial: PlanDraft;
  latestStatus: "draft" | "approved" | null;
  canApprove: boolean;
  /** The scheme requires a visit (CCTS, Detailed Procedure 6(9)); the waiver field is not offered. */
  siteVisitMandatory?: boolean;
  /** Source streams of the latest run, offered as sampling lines. */
  streams?: { streamId: string; label: string }[];
  /** An approved version exists, so a new one is a revision and needs a reason. */
  priorApproved?: boolean;
}) {
  const [sources, setSources] = useState<SourceDraft[]>(initial.sources ?? []);
  const [activities, setActivities] = useState(initial.activities ?? []);
  const [interviews, setInterviews] = useState(initial.interviews ?? []);
  const [controlsToTest, setControlsToTest] = useState<string[]>(initial.controlsToTest ?? []);
  const [revisionReason, setRevisionReason] = useState(initial.revisionReason ?? "");
  const setSource = (i: number, patch: Partial<SourceDraft>) => setSources(sources.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const unplanned = streams.filter((s) => !sources.some((x) => x.streamId === s.streamId));
  const { softReload, isRefreshing } = useSoftReload();
  const [factors, setFactors] = useState(
    defs.map((d) => {
      const existing = initial.factors.find((f) => f.key === d.key);
      return { key: d.key, rating: existing?.rating ?? ("low" as Rating), rationale: existing?.rationale ?? "" };
    })
  );
  const [override, setOverride] = useState(initial.sampleRateOverride ? String(initial.sampleRateOverride.rate) : "");
  const [overrideReason, setOverrideReason] = useState(initial.sampleRateOverride?.reason ?? "");
  const [waiver, setWaiver] = useState(initial.siteVisitWaiverReason ?? "");
  const [visits, setVisits] = useState(initial.visits);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [pending, setPending] = useState(false);

  function content(): PlanDraft {
    const rate = Number(override);
    return {
      // A factor left blank is not rated; the server then says which ones are missing.
      factors: factors.filter((f) => f.rationale.trim().length > 0),
      ...(override && Number.isFinite(rate) ? { sampleRateOverride: { rate, reason: overrideReason } } : {}),
      ...(waiver.trim() && !siteVisitMandatory ? { siteVisitWaiverReason: waiver.trim() } : {}),
      visits: visits.filter((v) => v.location.trim() && v.scope.trim()),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(sources.length
        ? {
            sources: sources.map((s) => ({
              ...s,
              selectionReason: s.selectionReason?.trim() || undefined,
              expectedSharePct: s.expectedSharePct === undefined || Number.isNaN(s.expectedSharePct) ? undefined : s.expectedSharePct,
              sampleSizeOverride: s.sampleSizeOverride && s.sampleSizeOverride.size > 0 ? s.sampleSizeOverride : undefined,
            })),
          }
        : {}),
      ...(activities.length ? { activities: activities.filter((a) => a.description.trim()) } : {}),
      ...(interviews.length ? { interviews: interviews.filter((x) => x.role.trim() && x.topic.trim()) } : {}),
      ...(controlsToTest.length ? { controlsToTest } : {}),
      ...(revisionReason.trim() ? { revisionReason: revisionReason.trim() } : {}),
    };
  }

  async function send(action: "save" | "approve") {
    setPending(true);
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "save" ? { engagementId, action, content: content() } : { engagementId, action }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; version?: number };
    setPending(false);
    if (!res.ok || !json.ok) {
      toast.error(json.error ?? "Could not save the plan");
      return;
    }
    toast.success(action === "approve" ? `Plan v${json.version} approved` : `Saved as v${json.version}`);
    softReload();
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {defs.map((d, i) => (
          <div key={d.key} className="grid gap-2 sm:grid-cols-[14rem_7rem_1fr]">
            <div>
              <Label className="mb-0">{d.label}</Label>
              <p className="text-xs text-mist-500">{d.prompt}</p>
            </div>
            <Select
              aria-label={`${d.label} rating`}
              value={factors[i]!.rating}
              onChange={(e) =>
                setFactors(factors.map((f, j) => (j === i ? { ...f, rating: e.target.value as Rating } : f)))
              }
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
            <Input
              aria-label={`${d.label} reason`}
              placeholder="Why this rating (at least 5 characters)"
              value={factors[i]!.rationale}
              onChange={(e) =>
                setFactors(factors.map((f, j) => (j === i ? { ...f, rationale: e.target.value } : f)))
              }
            />
          </div>
        ))}
      </div>

      <div>
        <p className="mb-1 text-[13px] font-medium text-mist-900">Sources: risk and data sampling</p>
        <p className="mb-2 text-xs text-mist-500">
          One line per source stream (Detailed Procedure 6(6), 6(8)(iv)-(vi)). Inherent and control risk set the number of records to
          test (ISO 14064-3 4.4.1, A.2.4.6); the size follows firm policy unless you override it with a reason.
        </p>
        <div className="space-y-3">
          {sources.map((s, i) => (
            <div key={s.streamId} className="rounded-md border border-mist-200 p-3 text-[13px]">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium">{s.label}</span>
                <Button variant="ghost" size="sm" aria-label="Remove source" onClick={() => setSources(sources.filter((_, j) => j !== i))}>
                  <Trash2 />
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[8rem_8rem_6rem_1fr]">
                <Select aria-label="Inherent risk" value={s.inherentRisk} onChange={(e) => setSource(i, { inherentRisk: e.target.value as Rating })}>
                  <option value="low">Inherent low</option>
                  <option value="medium">Inherent medium</option>
                  <option value="high">Inherent high</option>
                </Select>
                <Select aria-label="Control risk" value={s.controlRisk} onChange={(e) => setSource(i, { controlRisk: e.target.value as Rating })}>
                  <option value="low">Control low</option>
                  <option value="medium">Control medium</option>
                  <option value="high">Control high</option>
                </Select>
                <Input
                  aria-label="Expected share of emissions, %"
                  placeholder="Share %"
                  inputMode="decimal"
                  value={s.expectedSharePct === undefined ? "" : String(s.expectedSharePct)}
                  onChange={(e) => setSource(i, { expectedSharePct: e.target.value === "" ? undefined : Number(e.target.value) })}
                />
                <Input aria-label="Risk rationale" placeholder="Why these ratings" value={s.rationale} onChange={(e) => setSource(i, { rationale: e.target.value })} />
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_7rem_9rem_1fr]">
                <Input
                  aria-label="Population: what one record is"
                  placeholder="One record is… (daily DPR entry, monthly invoice)"
                  value={s.population.description}
                  onChange={(e) => setSource(i, { population: { ...s.population, description: e.target.value } })}
                />
                <Input
                  aria-label="Population size"
                  placeholder="Records"
                  inputMode="numeric"
                  value={String(s.population.count)}
                  onChange={(e) => setSource(i, { population: { ...s.population, count: Number(e.target.value) || 0 } })}
                />
                <Select aria-label="Selection" value={s.selection} onChange={(e) => setSource(i, { selection: e.target.value as "random" | "judgemental" })}>
                  <option value="random">Random</option>
                  <option value="judgemental">Judgemental</option>
                </Select>
                <Input
                  aria-label="Selection reason"
                  placeholder={s.selection === "judgemental" ? "Why these records (required)" : "Notes on selection (optional)"}
                  value={s.selectionReason ?? ""}
                  onChange={(e) => setSource(i, { selectionReason: e.target.value })}
                />
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-[7rem_1fr]">
                <Input
                  aria-label="Sample size override"
                  placeholder="Size"
                  inputMode="numeric"
                  value={s.sampleSizeOverride ? String(s.sampleSizeOverride.size) : ""}
                  onChange={(e) =>
                    setSource(i, {
                      sampleSizeOverride: e.target.value === "" ? undefined : { size: Number(e.target.value) || 0, reason: s.sampleSizeOverride?.reason ?? "" },
                    })
                  }
                />
                <Input
                  aria-label="Sample size override reason"
                  placeholder="Reason for overriding the policy size (at least 10 characters)"
                  value={s.sampleSizeOverride?.reason ?? ""}
                  disabled={!s.sampleSizeOverride}
                  onChange={(e) => s.sampleSizeOverride && setSource(i, { sampleSizeOverride: { ...s.sampleSizeOverride, reason: e.target.value } })}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...unplanned, ...(sources.some((s) => s.streamId === "production") ? [] : [{ streamId: "production", label: "Equivalent output" }])].map((s) => (
            <Button
              key={s.streamId}
              variant="secondary"
              size="sm"
              onClick={() =>
                setSources([
                  ...sources,
                  {
                    streamId: s.streamId,
                    label: s.label,
                    inherentRisk: "medium",
                    controlRisk: "medium",
                    rationale: "",
                    population: { description: "", count: 12 },
                    selection: "random",
                  },
                ])
              }
            >
              <Plus /> {s.label}
            </Button>
          ))}
        </div>
        {streams.length === 0 ? <FieldHint>Run a calculation to list the source streams here.</FieldHint> : null}
      </div>

      <div>
        <p className="mb-2 text-[13px] font-medium text-mist-900">Activities and schedule (6(8)(ii))</p>
        <div className="space-y-2">
          {activities.map((a, i) => (
            <div key={a.id} className="grid gap-2 sm:grid-cols-[1fr_12rem_10rem_9rem_auto]">
              <Input aria-label="Activity" placeholder="Activity" value={a.description} onChange={(e) => setActivities(activities.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <Select aria-label="Source" value={a.streamId ?? ""} onChange={(e) => setActivities(activities.map((x, j) => (j === i ? { ...x, streamId: e.target.value || undefined } : x)))}>
                <option value="">Whole engagement</option>
                {sources.map((s) => (
                  <option key={s.streamId} value={s.streamId}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <Input aria-label="Who" placeholder="Who" value={a.assignee ?? ""} onChange={(e) => setActivities(activities.map((x, j) => (j === i ? { ...x, assignee: e.target.value } : x)))} />
              <Input aria-label="When" type="date" value={a.plannedFor ?? ""} onChange={(e) => setActivities(activities.map((x, j) => (j === i ? { ...x, plannedFor: e.target.value } : x)))} />
              <Button variant="ghost" size="sm" aria-label="Remove activity" onClick={() => setActivities(activities.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button className="mt-2" variant="secondary" size="sm" onClick={() => setActivities([...activities, { id: rid("a"), description: "" }])}>
          <Plus /> Add activity
        </Button>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-medium text-mist-900">Interview plan (6(8)(viii))</p>
        <div className="space-y-2">
          {interviews.map((x, i) => (
            <div key={x.id} className="grid gap-2 sm:grid-cols-[14rem_1fr_9rem_auto]">
              <Input aria-label="Role to interview" placeholder="Role (shift in-charge, lab chemist)" value={x.role} onChange={(e) => setInterviews(interviews.map((y, j) => (j === i ? { ...y, role: e.target.value } : y)))} />
              <Input aria-label="Topic" placeholder="Topic" value={x.topic} onChange={(e) => setInterviews(interviews.map((y, j) => (j === i ? { ...y, topic: e.target.value } : y)))} />
              <Input aria-label="When" type="date" value={x.plannedFor ?? ""} onChange={(e) => setInterviews(interviews.map((y, j) => (j === i ? { ...y, plannedFor: e.target.value } : y)))} />
              <Button variant="ghost" size="sm" aria-label="Remove interview" onClick={() => setInterviews(interviews.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button className="mt-2" variant="secondary" size="sm" onClick={() => setInterviews([...interviews, { id: rid("i"), role: "", topic: "" }])}>
          <Plus /> Add interview
        </Button>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-medium text-mist-900">Data controls to test (6(8)(vii))</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CONTROL_CATALOGUE.map((c) => (
            <label key={c.key} className="flex items-start gap-2 text-[13px]">
              <input
                type="checkbox"
                className="mt-1"
                checked={controlsToTest.includes(c.key)}
                onChange={(e) => setControlsToTest(e.target.checked ? [...controlsToTest, c.key] : controlsToTest.filter((k) => k !== c.key))}
              />
              <span>
                <span className="font-medium">{c.label}</span>
                <span className="block text-xs text-mist-500">{c.basis}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {priorApproved ? (
        <div>
          <Label>Why this version changes the approved plan</Label>
          <Textarea
            value={revisionReason}
            onChange={(e) => setRevisionReason(e.target.value)}
            placeholder="The new risk, finding or change in scope that caused the revision (ISO 14064-3 4.4.2)."
            className="min-h-16"
          />
        </div>
      ) : null}

      <div>
        <p className="mb-2 text-[13px] font-medium text-mist-900">Planned site visits</p>
        <div className="space-y-2">
          {visits.map((v, i) => (
            <div key={v.id} className="grid gap-2 sm:grid-cols-[9rem_1fr_1.5fr_auto]">
              <Input
                aria-label="Planned date"
                type="date"
                value={v.plannedFor}
                onChange={(e) => setVisits(visits.map((x, j) => (j === i ? { ...x, plannedFor: e.target.value } : x)))}
              />
              <Input
                aria-label="Location"
                placeholder="Location"
                value={v.location}
                onChange={(e) => setVisits(visits.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)))}
              />
              <Input
                aria-label="Scope"
                placeholder="What will be checked"
                value={v.scope}
                onChange={(e) => setVisits(visits.map((x, j) => (j === i ? { ...x, scope: e.target.value } : x)))}
              />
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove visit"
                onClick={() => setVisits(visits.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        <Button
          className="mt-2"
          variant="secondary"
          size="sm"
          onClick={() =>
            setVisits([...visits, { id: `v${Date.now().toString(36)}`, plannedFor: "", location: "", scope: "" }])
          }
        >
          <Plus /> Add visit
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {siteVisitMandatory ? (
          <div>
            <Label>Site visit</Label>
            <p className="text-[13px] text-mist-600">
              Required in every CCTS verification (Detailed Procedure 6(9)). Plan at least one visit above; it cannot be waived.
            </p>
          </div>
        ) : (
          <div>
            <Label>If no site visit is needed, say why</Label>
            <Textarea
              value={waiver}
              onChange={(e) => setWaiver(e.target.value)}
              placeholder="Only if the assessment recommends a visit and you are not planning one."
              className="min-h-20"
            />
          </div>
        )}
        <div>
          <Label>Override the sampling rate (optional)</Label>
          <div className="grid grid-cols-[6rem_1fr] gap-2">
            <Input
              aria-label="Rate between 0 and 1"
              placeholder="0.25"
              inputMode="decimal"
              value={override}
              onChange={(e) => setOverride(e.target.value)}
            />
            <Input
              aria-label="Reason for the override"
              placeholder="Reason (at least 10 characters)"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div>
        <Label>Notes</Label>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || isRefreshing} onClick={() => void send("save")}>
          Save as new version
        </Button>
        {canApprove ? (
          <Button
            variant="secondary"
            disabled={pending || isRefreshing || latestStatus !== "draft"}
            onClick={() => void send("approve")}
          >
            Approve latest saved version
          </Button>
        ) : null}
      </div>
    </div>
  );
}
