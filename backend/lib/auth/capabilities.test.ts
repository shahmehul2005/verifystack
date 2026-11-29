import { describe, expect, it } from "vitest";
import {
  engagementLinksForRole,
  hasCapability,
  homePathFor,
  navForRole,
} from "./capabilities";

describe("DFD role capabilities", () => {
  it("does not let firm admin run verification work", () => {
    expect(hasCapability("firm_admin", "documents.upload")).toBe(false);
    expect(hasCapability("firm_admin", "runs.execute")).toBe(false);
    expect(hasCapability("firm_admin", "signoff.lead")).toBe(false);
    expect(hasCapability("firm_admin", "signoff.reviewer")).toBe(false);
    expect(hasCapability("firm_admin", "review.decide")).toBe(false);
    expect(hasCapability("firm_admin", "team.manage")).toBe(true);
    expect(hasCapability("firm_admin", "nav.audit")).toBe(true);
  });

  it("keeps the ADEETIE lifecycle out of firm administration", () => {
    // Measures, loan figures and phase blockers are P5–P7 material.
    expect(hasCapability("firm_admin", "adeetie.view")).toBe(false);
    expect(hasCapability("firm_admin", "adeetie.operate")).toBe(false);
    expect(hasCapability("verifier", "adeetie.view")).toBe(true);
    expect(hasCapability("verifier", "adeetie.operate")).toBe(false);
    expect(hasCapability("independent_reviewer", "adeetie.view")).toBe(true);
    expect(hasCapability("independent_reviewer", "adeetie.operate")).toBe(false);
    expect(hasCapability("lead_verifier", "adeetie.operate")).toBe(true);
  });

  it("shows no nav to a user with no membership yet", () => {
    // A signed-in user without an organisation has nothing org-scoped to open.
    expect(navForRole(null)).toEqual([]);
    expect(navForRole(undefined)).toEqual([]);
  });

  it("gives the lead P1, P5, D8 and P7 maker", () => {
    expect(hasCapability("lead_verifier", "engagements.create")).toBe(true);
    expect(hasCapability("lead_verifier", "runs.execute")).toBe(true);
    expect(hasCapability("lead_verifier", "factors.verify")).toBe(true);
    expect(hasCapability("lead_verifier", "nav.factors")).toBe(false);
    expect(hasCapability("lead_verifier", "signoff.lead")).toBe(true);
    expect(hasCapability("lead_verifier", "signoff.reviewer")).toBe(false);
    expect(hasCapability("lead_verifier", "team.manage")).toBe(false);
  });

  it("gives the verifier P2–P4 and P6, not sign-off or calc", () => {
    expect(hasCapability("verifier", "documents.upload")).toBe(true);
    expect(hasCapability("verifier", "documents.extract")).toBe(true);
    expect(hasCapability("verifier", "review.decide")).toBe(true);
    expect(hasCapability("verifier", "findings.decide")).toBe(true);
    expect(hasCapability("verifier", "runs.execute")).toBe(false);
    expect(hasCapability("verifier", "signoff.lead")).toBe(false);
    expect(hasCapability("verifier", "nav.team")).toBe(false);
  });

  it("gives the independent reviewer P4/P6/P7 checker only", () => {
    expect(hasCapability("independent_reviewer", "review.decide")).toBe(true);
    expect(hasCapability("independent_reviewer", "signoff.reviewer")).toBe(true);
    expect(hasCapability("independent_reviewer", "documents.upload")).toBe(false);
    expect(hasCapability("independent_reviewer", "runs.execute")).toBe(false);
    expect(hasCapability("independent_reviewer", "engagements.create")).toBe(false);
  });

  it("gives technical review only to the independent reviewer, planning only to the lead", () => {
    expect(hasCapability("independent_reviewer", "review.technical")).toBe(true);
    expect(hasCapability("lead_verifier", "review.technical")).toBe(false);
    expect(hasCapability("verifier", "review.technical")).toBe(false);
    expect(hasCapability("firm_admin", "review.technical")).toBe(false);
    expect(hasCapability("lead_verifier", "plan.manage")).toBe(true);
    expect(hasCapability("verifier", "plan.manage")).toBe(false);
    expect(hasCapability("independent_reviewer", "plan.manage")).toBe(false);
  });

  it("lets verifiers capture fieldwork but not stage or import engagements", () => {
    expect(hasCapability("verifier", "fieldwork.record")).toBe(true);
    expect(hasCapability("independent_reviewer", "fieldwork.record")).toBe(false);
    expect(hasCapability("firm_admin", "fieldwork.record")).toBe(false);
    expect(hasCapability("verifier", "engagements.stage")).toBe(false);
    expect(hasCapability("verifier", "engagements.import")).toBe(false);
    expect(hasCapability("lead_verifier", "engagements.stage")).toBe(true);
    expect(hasCapability("lead_verifier", "engagements.import")).toBe(true);
  });

  it("keeps nav and engagement tiles in sync with the same map", () => {
    expect(navForRole("firm_admin").map((i) => i.href)).toEqual([
      "/engagements",
      "/packs",
      "/audit",
      "/team",
    ]);
    expect(engagementLinksForRole("verifier").map((i) => i.slug)).toEqual([
      "plan",
      "documents",
      "workbench",
      "facts",
      "desk-review",
      "fieldwork",
      "runs",
      "findings",
      "ecm",
    ]);
    expect(engagementLinksForRole("independent_reviewer").some((i) => i.slug === "signoff")).toBe(
      true
    );
    expect(engagementLinksForRole("firm_admin").some((i) => i.slug === "ecm")).toBe(false);
    expect(engagementLinksForRole("verifier").some((i) => i.slug === "ecm")).toBe(true);
    expect(engagementLinksForRole("firm_admin").map((i) => i.slug)).toEqual(["documents"]);
    expect(homePathFor("firm_admin")).toBe("/team");
    expect(homePathFor("verifier")).toBe("/engagements");
  });

  describe("engagement links by scheme", () => {
    const slugs = (role: Parameters<typeof engagementLinksForRole>[0], scheme?: string | null) =>
      engagementLinksForRole(role, scheme).map((i) => i.slug);

    it("shows an ADEETIE engagement only the links its journey uses", () => {
      expect(slugs("verifier", "ADEETIE")).toEqual([
        "documents",
        "workbench",
        "runs",
        "findings",
        "ecm",
      ]);
      const lead = slugs("lead_verifier", "ADEETIE");
      expect(lead).toEqual(expect.arrayContaining(["documents", "workbench", "runs", "findings", "ecm", "signoff"]));
      for (const hidden of ["plan", "facts", "desk-review", "fieldwork", "technical-review", "package"]) {
        expect(lead).not.toContain(hidden);
      }
    });

    it("leaves a CCTS engagement exactly as it was", () => {
      expect(slugs("verifier", "CCTS")).toEqual(slugs("verifier"));
      expect(slugs("lead_verifier", "CCTS")).toEqual(slugs("lead_verifier"));
      expect(slugs("lead_verifier", "CCTS")).toEqual(
        expect.arrayContaining(["plan", "facts", "desk-review", "fieldwork", "technical-review", "package"])
      );
    });

    it("does not hide anything when the scheme is unknown", () => {
      expect(slugs("lead_verifier", null)).toEqual(slugs("lead_verifier"));
      expect(slugs("lead_verifier", undefined)).toEqual(slugs("lead_verifier"));
      expect(slugs("lead_verifier", "SOMETHING_NEW")).toEqual(slugs("lead_verifier"));
    });

    it("never adds a link a role could not see anyway", () => {
      for (const role of ["firm_admin", "verifier", "lead_verifier", "independent_reviewer"] as const) {
        const all = new Set(slugs(role));
        for (const s of slugs(role, "ADEETIE")) expect(all.has(s)).toBe(true);
      }
    });

    it("keeps the independent reviewer's sign-off on an ADEETIE engagement", () => {
      expect(slugs("independent_reviewer", "ADEETIE")).toContain("signoff");
    });
  });
});
