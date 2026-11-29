import { describe, expect, it } from "vitest";
import {
  AFFIRMATIVE_OUTCOME,
  OUTCOMES_BY_TYPE,
  OUTCOME_ISSUER_HINT,
  OUTCOME_LABEL,
  OUTCOME_SOURCE,
  OUTCOME_TYPES,
  OUTCOME_TYPE_LABEL,
  OutcomeError,
  assertCanCorrect,
  currentOutcomes,
  describeOutcome,
  isOutcomeType,
  parseOutcomeInput,
  supersededIds,
  todayInIndia,
  type OutcomeRecordLike,
} from "./outcomes";

const TODAY = "2026-11-29";
const DOC = "3f2b8c1e-5d4a-4e6b-9a7c-1d2e3f4a5b6c";
const OTHER = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const committee = {
  recordType: "committee_decision",
  outcome: "approved",
  occurredOn: "2026-10-14",
  issuer: "Technical Committee, BEE",
  referenceNo: "TC/2026/014",
};

function rejects(input: unknown, message: RegExp) {
  expect(() => parseOutcomeInput(input, TODAY)).toThrow(OutcomeError);
  expect(() => parseOutcomeInput(input, TODAY)).toThrow(message);
}

describe("every record type", () => {
  it("has a label, a source, an issuer hint and an affirmative outcome that belongs to it", () => {
    for (const type of OUTCOME_TYPES) {
      expect(OUTCOME_TYPE_LABEL[type]).toBeTruthy();
      expect(OUTCOME_SOURCE[type]).toMatch(/^(IG|OG)/);
      expect(OUTCOME_ISSUER_HINT[type]).toBeTruthy();
      expect(OUTCOMES_BY_TYPE[type]).toContain(AFFIRMATIVE_OUTCOME[type]);
      for (const outcome of OUTCOMES_BY_TYPE[type]) expect(OUTCOME_LABEL[outcome]).toBeTruthy();
    }
  });

  it("matches the types and outcomes the database allows (migration 0031)", () => {
    expect([...OUTCOME_TYPES]).toEqual([
      "committee_decision",
      "loan_sanction",
      "completion_notice",
      "mv_acceptance",
      "subvention_claim",
    ]);
    expect(OUTCOMES_BY_TYPE.committee_decision).toEqual(["approved", "changes_requested", "rejected"]);
    expect(OUTCOMES_BY_TYPE.loan_sanction).toEqual(["sanctioned", "declined"]);
    expect(OUTCOMES_BY_TYPE.completion_notice).toEqual(["notified"]);
    expect(OUTCOMES_BY_TYPE.mv_acceptance).toEqual(["accepted", "returned", "rejected"]);
    expect(OUTCOMES_BY_TYPE.subvention_claim).toEqual([
      "commencement_directed",
      "claim_lodged",
      "claim_approved",
      "claim_rejected",
      "released",
    ]);
  });

  it("recognises a type", () => {
    expect(isOutcomeType("loan_sanction")).toBe(true);
    expect(isOutcomeType("bribe")).toBe(false);
  });
});

describe("parseOutcomeInput: a record with its evidence", () => {
  it("accepts a committee decision that cites a reference", () => {
    expect(parseOutcomeInput(committee, TODAY)).toEqual(committee);
  });

  it("accepts a record with only the letter attached", () => {
    const { referenceNo: _ref, ...rest } = committee;
    expect(parseOutcomeInput({ ...rest, documentId: DOC }, TODAY).documentId).toBe(DOC);
  });

  it("treats blank form fields as not given", () => {
    const input = parseOutcomeInput(
      { ...committee, documentId: "", amountInr: null, ratePct: "", periodLabel: "  ", note: "", supersedesId: null },
      TODAY
    );
    expect(input).toEqual(committee);
  });

  it("refuses a record with neither a reference nor a letter", () => {
    const { referenceNo: _ref, ...rest } = committee;
    rejects(rest, /reference printed on the letter, attach the letter/);
    rejects({ ...rest, referenceNo: "   " }, /reference printed on the letter/);
  });

  it("takes the date of the document, today included, never a future one", () => {
    expect(parseOutcomeInput({ ...committee, occurredOn: TODAY }, TODAY).occurredOn).toBe(TODAY);
    rejects({ ...committee, occurredOn: "2026-11-30" }, /in the future/);
  });

  it("refuses a date that is not a real day", () => {
    rejects({ ...committee, occurredOn: "2026-02-31" }, /not a real date/);
    rejects({ ...committee, occurredOn: "14/10/2026" }, /YYYY-MM-DD/);
    rejects({ ...committee, occurredOn: undefined }, /date on the document/);
  });

  it("refuses an unknown type, and an outcome the type does not have", () => {
    rejects({ ...committee, recordType: "bribe" }, /what kind of record/);
    rejects({ ...committee, outcome: "sanctioned" }, /not an outcome of a committee decision/);
    rejects({ ...committee, outcome: "" }, /Choose the outcome/);
  });

  it("needs an issuer", () => {
    rejects({ ...committee, issuer: " " }, /who decided/);
    rejects({ ...committee, issuer: "x" }, /who decided/);
    rejects({ ...committee, issuer: "x".repeat(201) }, /too long/);
  });

  it("refuses a document id that is not an id", () => {
    rejects({ ...committee, documentId: "not-an-id" }, /not a valid document/);
  });

  it("refuses something that is not an object", () => {
    rejects(null, /Fill in the record/);
    rejects("approved", /Fill in the record/);
    rejects([committee], /Fill in the record/);
    rejects(undefined, /Fill in the record/);
  });

  it("never shows the person a library's own wording", () => {
    const bad: unknown[] = [
      {},
      { recordType: 5 },
      { ...committee, issuer: 7 },
      { ...committee, occurredOn: 20261014 },
      { ...committee, referenceNo: { a: 1 } },
      { ...committee, note: ["x"] },
    ];
    for (const input of bad) {
      try {
        parseOutcomeInput(input, TODAY);
        throw new Error("should have been refused");
      } catch (e) {
        expect(e).toBeInstanceOf(OutcomeError);
        expect((e as Error).message).not.toMatch(/Invalid input|expected .*received|Required/i);
      }
    }
  });

  it("writes each type's name in a sentence without mangling DPR or M&V", () => {
    for (const type of OUTCOME_TYPES) {
      const wrong = type === "committee_decision" ? "sanctioned" : "approved";
      try {
        parseOutcomeInput({ recordType: type, outcome: wrong, occurredOn: "2026-10-14", issuer: "Someone", referenceNo: "x" }, TODAY);
        throw new Error("should have been refused");
      } catch (e) {
        const message = (e as Error).message;
        expect(message).toMatch(/is not an outcome of a /);
        expect(message).not.toMatch(/\bdpr\b|\bm&v\b/);
      }
    }
    rejects(
      { recordType: "mv_acceptance", outcome: "sanctioned", occurredOn: "2026-10-14", issuer: "PMU", referenceNo: "x" },
      /not an outcome of a M&V report decision/
    );
  });
});

describe("parseOutcomeInput: loan sanction", () => {
  const sanction = {
    recordType: "loan_sanction",
    outcome: "sanctioned",
    occurredOn: "2026-11-02",
    issuer: "UCO Bank",
    referenceNo: "UCO/MSME/2026/3321",
    amountInr: 2_500_000,
    ratePct: 9.5,
  };

  it("accepts a sanction with its amount and rate", () => {
    expect(parseOutcomeInput(sanction, TODAY)).toEqual(sanction);
  });

  it("makes a sanction state its amount and its rate", () => {
    const { amountInr: _a, ...noAmount } = sanction;
    const { ratePct: _r, ...noRate } = sanction;
    rejects(noAmount, /sanctioned amount/);
    rejects(noRate, /sanctioned interest rate/);
  });

  it("does not ask a declined loan for terms, but takes them if given", () => {
    const declined = { recordType: "loan_sanction", outcome: "declined", occurredOn: "2026-11-02", issuer: "UCO Bank", referenceNo: "x" };
    expect(parseOutcomeInput(declined, TODAY).outcome).toBe("declined");
    expect(parseOutcomeInput({ ...declined, amountInr: 100 }, TODAY).amountInr).toBe(100);
  });

  it("bounds the amount and the rate", () => {
    rejects({ ...sanction, amountInr: 0 }, /more than zero/);
    rejects({ ...sanction, amountInr: -5 }, /more than zero/);
    rejects({ ...sanction, amountInr: 2e12 }, /too large/);
    rejects({ ...sanction, ratePct: 0 }, /more than zero/);
    rejects({ ...sanction, ratePct: 101 }, /cannot exceed 100/);
    rejects({ ...sanction, amountInr: "2500000" }, /must be a number/);
  });
});

describe("parseOutcomeInput: fields that belong to one type", () => {
  it("allows an amount on a sanction or a subvention record only", () => {
    rejects({ ...committee, amountInr: 10 }, /committee decision has no amount/);
    rejects({ recordType: "completion_notice", outcome: "notified", occurredOn: "2026-11-02", issuer: "Satluj Castings", referenceNo: "x", amountInr: 10 }, /no amount/);
  });

  it("allows a rate on a sanction only", () => {
    rejects({ ...committee, ratePct: 5 }, /no interest rate/);
    rejects({ recordType: "subvention_claim", outcome: "released", occurredOn: "2026-11-02", issuer: "UCO Bank", referenceNo: "x", periodLabel: "Q3", ratePct: 5 }, /no interest rate/);
  });

  it("allows a claim period on a subvention record only", () => {
    rejects({ ...committee, periodLabel: "Q3 FY2027-28" }, /no claim period/);
  });
});

describe("parseOutcomeInput: subvention", () => {
  const base = { recordType: "subvention_claim", occurredOn: "2026-11-02", issuer: "UCO Bank", referenceNo: "CLM/1" };

  it("needs a period for a claim, a rejection or a release, not for the direction to begin", () => {
    for (const outcome of ["claim_lodged", "claim_approved", "claim_rejected", "released"]) {
      rejects({ ...base, outcome }, /period the claim covers/);
      expect(parseOutcomeInput({ ...base, outcome, periodLabel: "Q3 FY2027-28", amountInr: 41_250 }, TODAY).periodLabel).toBe("Q3 FY2027-28");
    }
    expect(parseOutcomeInput({ ...base, outcome: "commencement_directed", issuer: "BEE" }, TODAY).outcome).toBe("commencement_directed");
  });
});

describe("parseOutcomeInput: corrections", () => {
  it("needs a reason when it corrects an earlier record", () => {
    rejects({ ...committee, supersedesId: OTHER }, /why this record corrects/);
    rejects({ ...committee, supersedesId: OTHER, note: "oops" }, /why this record corrects/);
    const ok = parseOutcomeInput({ ...committee, supersedesId: OTHER, note: "The letter was misread: it approved." }, TODAY);
    expect(ok.supersedesId).toBe(OTHER);
  });

  it("refuses a correction target that is not an id", () => {
    rejects({ ...committee, supersedesId: "nope", note: "A valid reason." }, /not a valid record/);
  });
});

describe("corrections and what still counts", () => {
  const rec = (id: string, record_type: OutcomeRecordLike["record_type"], supersedes_id: string | null = null): OutcomeRecordLike => ({
    id,
    record_type,
    supersedes_id,
  });

  it("drops a record that a later record replaces, and keeps the replacement", () => {
    const rows = [rec("a", "committee_decision"), rec("b", "committee_decision", "a"), rec("c", "loan_sanction")];
    expect(supersededIds(rows)).toEqual(new Set(["a"]));
    expect(currentOutcomes(rows).map((r) => r.id)).toEqual(["b", "c"]);
  });

  it("follows a chain of corrections to the last one", () => {
    const rows = [rec("a", "mv_acceptance"), rec("b", "mv_acceptance", "a"), rec("c", "mv_acceptance", "b")];
    expect(currentOutcomes(rows).map((r) => r.id)).toEqual(["c"]);
  });

  it("keeps every record when nothing is corrected, and handles none", () => {
    const rows = [rec("a", "completion_notice"), rec("b", "completion_notice")];
    expect(currentOutcomes(rows)).toHaveLength(2);
    expect(currentOutcomes([])).toEqual([]);
  });

  it("allows a correction of the same type that has not been corrected", () => {
    expect(() => assertCanCorrect(rec("a", "committee_decision"), { recordType: "committee_decision" }, false)).not.toThrow();
  });

  it("refuses a correction of a record that is missing, of another type, or already corrected", () => {
    expect(() => assertCanCorrect(null, { recordType: "committee_decision" }, false)).toThrow(/not found on this engagement/);
    expect(() => assertCanCorrect(undefined, { recordType: "committee_decision" }, false)).toThrow(OutcomeError);
    expect(() => assertCanCorrect(rec("a", "loan_sanction"), { recordType: "committee_decision" }, false)).toThrow(/same kind of record/);
    expect(() => assertCanCorrect(rec("a", "committee_decision"), { recordType: "committee_decision" }, true)).toThrow(/already been corrected/);
  });
});

describe("describeOutcome and todayInIndia", () => {
  it("writes one line for a record", () => {
    expect(describeOutcome({ record_type: "committee_decision", outcome: "approved" })).toBe("Committee decision on the DPR: Approved");
    expect(describeOutcome({ record_type: "subvention_claim", outcome: "released" })).toBe("Interest subvention: Released");
  });

  it("gives the Indian date, which is ahead of UTC late in the evening", () => {
    // 20:00 UTC on 28 November is 01:30 on 29 November in India.
    expect(todayInIndia(new Date("2026-11-28T20:00:00Z"))).toBe("2026-11-29");
    expect(todayInIndia(new Date("2026-11-28T10:00:00Z"))).toBe("2026-11-28");
  });

  it("lets a person record a document dated today in India even when UTC is still yesterday", () => {
    const today = todayInIndia(new Date("2026-11-28T20:00:00Z"));
    expect(parseOutcomeInput({ ...committee, occurredOn: "2026-11-29" }, today).occurredOn).toBe("2026-11-29");
  });
});
