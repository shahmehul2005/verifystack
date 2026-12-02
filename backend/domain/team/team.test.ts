import { describe, expect, it } from "vitest";
import { assertSignerOnTeam, evaluateTeam, evaluateTeamState, type TeamContent, type TeamMember } from "./team";

const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const lv = (c: Partial<TeamMember> = {}): TeamMember => ({
  id: "lead",
  userId: U(1),
  name: "Lead One",
  role: "lead_verifier",
  credentials: [
    { kind: "bee_accredited_energy_auditor", reference: "AEA-0001" },
    { kind: "iso_14064_lead_verifier", reference: "LV-1", validUntil: "2030-01-01" },
  ],
  ...c,
});
const v = (id: string, n: number): TeamMember => ({
  id,
  userId: U(n),
  name: `Verifier ${id}`,
  role: "verifier",
  credentials: [
    { kind: "bee_certified_energy_auditor", reference: `CEA-${id}` },
    { kind: "iso_14064_lead_verifier", reference: `LV-${id}` },
  ],
});
const expert: TeamMember = { id: "se", name: "Sector Expert", role: "sector_expert", credentials: [{ kind: "sector_experience", reference: "Cement kilns", years: 12 }] };
const reviewer: TeamMember = { ...lv({ id: "rev", userId: U(9), name: "Reviewer", role: "independent_reviewer" }) };
const full: TeamContent = { members: [lv(), v("a", 2), v("b", 3), expert, reviewer] };
const today = "2026-12-02";

describe("engagement team under CCTS (ACVA accreditation Table 3, 5.4)", () => {
  it("accepts a team of four with qualified roles and a reviewer off the team", () => {
    expect(evaluateTeam(full, "CCTS", today)).toEqual({ outcome: "complete", blockers: [] });
  });

  it("counts the team without the reviewer and needs four", () => {
    const r = evaluateTeam({ members: [lv(), v("a", 2), expert, reviewer] }, "CCTS", today);
    expect(r.blockers.map((b) => b.code)).toContain("team_size");
  });

  it("rejects a reviewer who is on the team, an expired certificate, a short sector record and an external without agreement", () => {
    const r = evaluateTeam(
      {
        members: [
          lv({ credentials: [{ kind: "bee_accredited_energy_auditor", reference: "A" }, { kind: "iso_14064_lead_verifier", reference: "L", validUntil: "2025-01-01" }] }),
          v("a", 2),
          v("b", 3),
          { ...expert, external: true, credentials: [{ kind: "sector_experience", reference: "x", years: 4 }] },
          { ...reviewer, userId: U(2) },
        ],
      },
      "CCTS",
      today
    );
    expect(r.outcome).toBe("incomplete");
    expect(r.blockers.map((b) => b.code)).toEqual(
      expect.arrayContaining(["reviewer_on_team", "credential", "sector_expert_experience", "external_agreement"])
    );
  });

  it("lets a qualified member double as the sector expert (5.4.6)", () => {
    const m = { ...v("c", 4), alsoSectorExpert: true, credentials: [...v("c", 4).credentials, { kind: "sector_experience" as const, reference: "x", years: 10 }] };
    expect(evaluateTeam({ members: [lv(), v("a", 2), v("b", 3), m, reviewer] }, "CCTS", today).outcome).toBe("complete");
  });

  it("asks only for a team leader where CCTS rules do not apply (ISO A.2.2.3)", () => {
    expect(evaluateTeam({ members: [lv({ credentials: [] })] }, "ADEETIE", today).outcome).toBe("complete");
  });

  it("only the named lead and reviewer act in those roles", () => {
    const state = evaluateTeamState({ required: true, latest: { outcome: "complete", content: full } });
    expect(() => assertSignerOnTeam(state, "lead_verifier", U(1))).not.toThrow();
    expect(() => assertSignerOnTeam(state, "lead_verifier", U(2))).toThrow(/team leader/);
    expect(() => assertSignerOnTeam(state, "independent_reviewer", U(1))).toThrow(/independent reviewer/);
    expect(() => assertSignerOnTeam(evaluateTeamState({ required: true, latest: null }), "lead_verifier", U(1))).toThrow(/No verification team/);
    expect(() => assertSignerOnTeam(evaluateTeamState({ required: false, latest: null }), "lead_verifier", U(5))).not.toThrow();
  });
});
