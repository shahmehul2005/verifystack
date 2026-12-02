"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useSoftReload } from "@/lib/soft-reload";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  ASSURANCE_LABEL,
  ASSURANCE_LEVELS,
  ENGAGEMENT_TYPES,
  ENGAGEMENT_TYPE_LABEL,
  GHG_GASES,
} from "@verifystack/backend/domain/engagements/termsOptions";
import type { EngagementTerms } from "@verifystack/backend/domain/engagements/terms";

/**
 * Engagement terms (ISO 14064-3 5.1). The page prefills from the programme; the verifier confirms.
 * The server checks the terms against the programme's rules and records a new version.
 */
export function TermsForm({
  engagementId,
  initial,
  fixed,
}: {
  engagementId: string;
  initial: EngagementTerms;
  /** Fields the programme fixes, shown but not editable. */
  fixed: { engagementType?: string; levelOfAssurance?: string; maxMaterialityPct?: number };
}) {
  const { softReload, isRefreshing } = useSoftReload();
  const [t, setT] = useState(initial);
  const [criteria, setCriteria] = useState(initial.criteria.map((c) => `${c.title} | ${c.version}`).join("\n"));
  const [users, setUsers] = useState(initial.intendedUsers.join("\n"));
  const [pending, setPending] = useState(false);
  const set = <K extends keyof EngagementTerms>(k: K, v: EngagementTerms[K]) => setT({ ...t, [k]: v });

  async function save() {
    setPending(true);
    const terms: EngagementTerms = {
      ...t,
      criteria: criteria
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [title, ...rest] = l.split("|");
          return { title: (title ?? "").trim(), version: rest.join("|").trim() };
        }),
      intendedUsers: users
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    };
    const res = await fetch("/api/terms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engagementId, terms }),
    });
    const json = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok || !json.ok) {
      toast.error(json.error ?? "Terms were not recorded");
      return;
    }
    if (json.outcome === "blocked") toast.warning(`v${json.version} recorded, but it breaks a programme rule.`);
    else toast.success(`Terms v${json.version} recorded`);
    softReload();
  }

  return (
    <div className="space-y-4 text-[13px]">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label>Type of engagement</Label>
          <Select
            value={t.engagementType}
            disabled={Boolean(fixed.engagementType)}
            onChange={(e) => set("engagementType", e.target.value as EngagementTerms["engagementType"])}
          >
            {ENGAGEMENT_TYPES.map((v) => (
              <option key={v} value={v}>
                {ENGAGEMENT_TYPE_LABEL[v]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Level of assurance</Label>
          <Select
            value={t.levelOfAssurance}
            disabled={Boolean(fixed.levelOfAssurance)}
            onChange={(e) => set("levelOfAssurance", e.target.value as EngagementTerms["levelOfAssurance"])}
          >
            {ASSURANCE_LEVELS.map((v) => (
              <option key={v} value={v}>
                {ASSURANCE_LABEL[v]}
              </option>
            ))}
          </Select>
          {fixed.levelOfAssurance ? <FieldHint>Fixed by the programme.</FieldHint> : null}
        </div>
        <div>
          <Label>Materiality threshold (%)</Label>
          <div className="grid grid-cols-[5rem_1fr] gap-2">
            <Input
              type="number"
              step="0.1"
              min="0.1"
              max={fixed.maxMaterialityPct ?? 10}
              value={t.materiality.quantitativePct}
              onChange={(e) => set("materiality", { ...t.materiality, quantitativePct: Number(e.target.value) })}
            />
            <Select
              value={t.materiality.basis}
              onChange={(e) => set("materiality", { ...t.materiality, basis: e.target.value as "total" | "per_category" })}
            >
              <option value="per_category">of total, and of direct and indirect each</option>
              <option value="total">of total emissions only</option>
            </Select>
          </div>
          {fixed.maxMaterialityPct ? <FieldHint>No looser than {fixed.maxMaterialityPct}% under this programme.</FieldHint> : null}
        </div>
      </div>
      <div>
        <Label>Objectives</Label>
        <Textarea value={t.objectives} onChange={(e) => set("objectives", e.target.value)} className="min-h-16" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Criteria (one per line: title | version)</Label>
          <Textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} className="min-h-24 font-mono text-xs" />
        </div>
        <div>
          <Label>Intended users (one per line)</Label>
          <Textarea value={users} onChange={(e) => setUsers(e.target.value)} className="min-h-24" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Responsible party</Label>
          <Input value={t.responsibleParty} onChange={(e) => set("responsibleParty", e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Period from</Label>
            <Input type="date" value={t.scope.periodStart} onChange={(e) => set("scope", { ...t.scope, periodStart: e.target.value })} />
          </div>
          <div>
            <Label>Period to</Label>
            <Input type="date" value={t.scope.periodEnd} onChange={(e) => set("scope", { ...t.scope, periodEnd: e.target.value })} />
          </div>
        </div>
      </div>
      <div>
        <Label>Boundary</Label>
        <Textarea value={t.scope.boundary} onChange={(e) => set("scope", { ...t.scope, boundary: e.target.value })} className="min-h-16" />
      </div>
      <div>
        <Label>Greenhouse gases in scope</Label>
        <div className="flex flex-wrap gap-3">
          {GHG_GASES.map((g) => (
            <label key={g} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={t.scope.ghgs.includes(g)}
                onChange={(e) =>
                  set("scope", {
                    ...t.scope,
                    ghgs: e.target.checked ? [...t.scope.ghgs, g] : t.scope.ghgs.filter((x) => x !== g),
                  })
                }
              />
              {g}
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Exclusions</Label>
          <Textarea
            value={t.scope.exclusions ?? ""}
            onChange={(e) => set("scope", { ...t.scope, exclusions: e.target.value })}
            className="min-h-16"
          />
        </div>
        <div>
          <Label>Qualitative materiality</Label>
          <Textarea
            value={t.materiality.qualitative}
            onChange={(e) => set("materiality", { ...t.materiality, qualitative: e.target.value })}
            className="min-h-16"
          />
        </div>
      </div>
      <Button onClick={save} disabled={pending || isRefreshing}>
        {pending ? "Recording…" : "Record terms (new version)"}
      </Button>
    </div>
  );
}
