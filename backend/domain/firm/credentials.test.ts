import { describe, expect, it } from "vitest";
import {
  CredentialError,
  adeetieCredentialWarning,
  credentialAuditSnapshot,
  credentialOn,
  parseCredentialInput,
  type CredentialRow,
} from "./credentials";

const TODAY = "2026-12-01";

const row = (over: Partial<CredentialRow> = {}): CredentialRow => ({
  id: "c1",
  kind: "bee_empanelment",
  reference_no: "BEE/EA/2025/118",
  issuer: "Bureau of Energy Efficiency",
  valid_from: "2025-04-01",
  valid_until: "2028-03-31",
  ...over,
});

describe("parseCredentialInput", () => {
  const good = {
    kind: "bee_empanelment",
    referenceNo: " BEE/EA/2025/118 ",
    issuer: "Bureau of Energy Efficiency",
    validFrom: "2025-04-01",
    validUntil: "2028-03-31",
  };

  it("accepts a complete credential and trims it", () => {
    const r = parseCredentialInput(good, TODAY);
    expect(r.referenceNo).toBe("BEE/EA/2025/118");
    expect(r.validUntil).toBe("2028-03-31");
  });

  it("treats a blank end date and scope as absent", () => {
    const r = parseCredentialInput({ ...good, validUntil: "", scopeNote: "  " }, TODAY);
    expect(r.validUntil).toBeUndefined();
    expect(r.scopeNote).toBeUndefined();
  });

  it("refuses an unknown kind, a missing reference, an impossible date and reversed dates", () => {
    expect(() => parseCredentialInput({ ...good, kind: "nabl" }, TODAY)).toThrow(CredentialError);
    expect(() => parseCredentialInput({ ...good, referenceNo: "" }, TODAY)).toThrow(/reference number/);
    expect(() => parseCredentialInput({ ...good, validFrom: "2025-02-30" }, TODAY)).toThrow(/real date/);
    expect(() => parseCredentialInput({ ...good, validUntil: "2024-01-01" }, TODAY)).toThrow(/before its start/);
  });

  it("refuses a credential that has not started yet", () => {
    expect(() => parseCredentialInput({ ...good, validFrom: "2027-01-01", validUntil: "" }, TODAY)).toThrow(/future/);
  });

  it("refuses a body that is not an object", () => {
    expect(() => parseCredentialInput(null, TODAY)).toThrow(CredentialError);
  });
});

describe("credentialOn", () => {
  it("is current inside the validity window, including its first and last day", () => {
    expect(credentialOn([row()], "bee_empanelment", TODAY).status).toBe("current");
    expect(credentialOn([row()], "bee_empanelment", "2025-04-01").status).toBe("current");
    expect(credentialOn([row()], "bee_empanelment", "2028-03-31").status).toBe("current");
  });

  it("is current with no end date stated", () => {
    expect(credentialOn([row({ valid_until: null })], "bee_empanelment", TODAY).status).toBe("current");
  });

  it("is expired after the end date, and names the latest expired record", () => {
    const s = credentialOn(
      [row({ id: "old", valid_until: "2024-03-31", valid_from: "2021-04-01" }), row({ id: "newer", valid_until: "2026-03-31" })],
      "bee_empanelment",
      TODAY
    );
    expect(s.status).toBe("expired");
    if (s.status === "expired") expect(s.credential.id).toBe("newer");
  });

  it("does not count a credential that starts after the date", () => {
    expect(credentialOn([row({ valid_from: "2027-01-01", valid_until: null })], "bee_empanelment", TODAY).status).toBe("none");
  });

  it("does not count another kind", () => {
    expect(credentialOn([row({ kind: "acva_accreditation" })], "bee_empanelment", TODAY).status).toBe("none");
  });

  it("prefers a current renewal over an expired one", () => {
    const s = credentialOn(
      [row({ id: "old", valid_until: "2025-03-31", valid_from: "2022-04-01" }), row({ id: "renewed" })],
      "bee_empanelment",
      TODAY
    );
    expect(s.status === "current" && s.credential.id).toBe("renewed");
  });
});

describe("adeetieCredentialWarning", () => {
  it("is silent with a current empanelment", () => {
    expect(adeetieCredentialWarning([row()], TODAY)).toBeNull();
  });

  it("warns, without blocking, when none is recorded", () => {
    const w = adeetieCredentialWarning([], TODAY);
    expect(w).toMatch(/no BEE empanelment recorded/);
    expect(w).toMatch(/You can still open the engagement/);
    expect(w).toMatch(/IG 15\(b\)/);
  });

  it("names the expired empanelment and its end date", () => {
    expect(adeetieCredentialWarning([row({ valid_until: "2026-03-31" })], TODAY)).toMatch(
      /BEE\/EA\/2025\/118\) ended on 2026-03-31/
    );
  });

  it("is not satisfied by an ACVA accreditation", () => {
    expect(adeetieCredentialWarning([row({ kind: "acva_accreditation" })], TODAY)).not.toBeNull();
  });
});

describe("credentialAuditSnapshot", () => {
  it("records what the firm held when the engagement opened", () => {
    expect(credentialAuditSnapshot([row()], TODAY)).toEqual({
      status: "current",
      reference_no: "BEE/EA/2025/118",
      valid_until: "2028-03-31",
    });
    expect(credentialAuditSnapshot([], TODAY)).toEqual({ status: "none" });
    expect(credentialAuditSnapshot(null, TODAY)).toEqual({ status: "unavailable" });
  });
});
