import { describe, expect, it } from "vitest";
import { assertStatementVersionAllowed, statementHistory, type StatementVersionInput } from "./reported";

const DOC = "00000000-0000-4000-8000-0000000000aa";
const base: StatementVersionInput = {
  values: { direct: 300_000, indirect: 15_000, deductions: null, total: 315_000, output: 494_000 },
  sourceDocumentId: DOC,
  sourcePage: 4,
  sourceReference: "",
  reason: "",
  findingIds: [],
};

describe("reported statement versions (CCTS 6(5), 6(14)(ii); ISO A.2.3.2)", () => {
  it("needs the entity's document under CCTS, and a place in it", () => {
    expect(() => assertStatementVersionAllowed({ ...base, sourceDocumentId: null }, { scheme: "CCTS", nextVersion: 1 })).toThrow(/entity's document/);
    expect(() => assertStatementVersionAllowed({ ...base, sourcePage: null }, { scheme: "CCTS", nextVersion: 1 })).toThrow(/where in the document/);
    expect(() => assertStatementVersionAllowed({ ...base, sourceDocumentId: null, sourcePage: null }, { scheme: "ADEETIE", nextVersion: 1 })).not.toThrow();
  });

  it("needs a reason for any revision", () => {
    expect(() => assertStatementVersionAllowed(base, { scheme: "CCTS", nextVersion: 2 })).toThrow(/reason/);
    expect(() =>
      assertStatementVersionAllowed({ ...base, reason: "Coal receipts corrected after CL-3 response." }, { scheme: "CCTS", nextVersion: 2 })
    ).not.toThrow();
  });

  it("lists the differences between the initial and the latest version", () => {
    const row = (version: number, values: unknown) => ({ version, values, source_document_id: DOC, source_page: 1, source_reference: "", reason: "" });
    const h = statementHistory([
      row(3, { ...base.values, direct: 301_200, total: 316_200 }),
      row(2, { broken: true }),
      row(1, base.values),
    ]);
    expect(h.latest?.version).toBe(3);
    expect(h.initial?.version).toBe(1);
    expect(h.unreadable).toEqual([2]);
    expect(h.changes).toEqual([
      { key: "direct", initial: 300_000, latest: 301_200, difference: 1_200 },
      { key: "total", initial: 315_000, latest: 316_200, difference: 1_200 },
    ]);
  });
});
