import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@verifystack/backend/lib/supabase/types";

vi.mock("server-only", () => ({}));

import {
  countOutcomesCitingDocument,
  documentInEngagement,
  findOutcome,
  findSanctionedLoan,
  insertOutcome,
  isMissingTable,
  isOutcomeCorrected,
  listLetterCandidates,
  listOutcomes,
} from "./adeetieOutcomes";
import { OutcomeError, type OutcomeInput } from "../../domain/adeetie/outcomes";

const ORG = "org-a";
const ENG = "eng-1";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null; count?: number | null };

/**
 * A recording stand-in for the Supabase query builder. It applies `eq` filters to an
 * in-memory table, remembers every call, and can be told to answer with an error.
 */
function fakeClient(tables: Record<string, Row[]>, failure?: { table: string; error: Result["error"] }) {
  const calls: { table: string; eq: Record<string, unknown>; inserted?: Row; order: string[] }[] = [];
  const client = {
    from(table: string) {
      const call: (typeof calls)[number] = { table, eq: {}, order: [] };
      calls.push(call);
      const filters: Array<(r: Row) => boolean> = [];
      let single: "single" | "maybe" | null = null;
      let head = false;
      let limit: number | null = null;
      const rows = () => {
        const out = (tables[table] ?? []).filter((r) => filters.every((f) => f(r)));
        return limit === null ? out : out.slice(0, limit);
      };
      const result = (): Result => {
        if (failure && failure.table === table) return { data: null, error: failure.error, count: null };
        if (call.inserted) return { data: call.inserted, error: null };
        const all = rows();
        if (head) return { data: null, error: null, count: all.length };
        if (single) return { data: all[0] ?? null, error: null };
        return { data: all, error: null };
      };
      const b: Record<string, unknown> = {};
      b.select = (_cols?: string, opts?: { head?: boolean }) => {
        if (opts?.head) head = true;
        return b;
      };
      b.eq = (col: string, val: unknown) => {
        call.eq[col] = val;
        filters.push((r) => r[col] === val);
        return b;
      };
      b.order = (col: string) => {
        call.order.push(col);
        return b;
      };
      b.limit = (n: number) => {
        limit = n;
        return b;
      };
      b.maybeSingle = () => {
        single = "maybe";
        return Promise.resolve(result());
      };
      b.single = () => {
        single = "single";
        return Promise.resolve(result());
      };
      b.insert = (values: Row) => {
        call.inserted = { id: "new-id", created_at: "2026-11-29T00:00:00Z", ...values };
        return b;
      };
      b.then = (resolve: (r: Result) => unknown) => Promise.resolve(result()).then(resolve);
      return b;
    },
  } as unknown as SupabaseClient<Database>;
  return { client, calls };
}

const RECORDS: Row[] = [
  { id: "r1", organization_id: ORG, engagement_id: ENG, record_type: "committee_decision", supersedes_id: null, document_id: "d1" },
  { id: "r2", organization_id: ORG, engagement_id: ENG, record_type: "committee_decision", supersedes_id: "r1", document_id: null },
  { id: "r3", organization_id: "org-b", engagement_id: ENG, record_type: "loan_sanction", supersedes_id: null, document_id: "d9" },
  { id: "r4", organization_id: ORG, engagement_id: "eng-2", record_type: "loan_sanction", supersedes_id: null, document_id: null },
];

describe("isMissingTable", () => {
  it("recognises both ways a missing table is reported", () => {
    expect(isMissingTable({ code: "42P01", message: "relation does not exist" })).toBe(true);
    expect(isMissingTable({ code: "PGRST205", message: "not in the schema cache" })).toBe(true);
  });

  it("does not hide any other error", () => {
    expect(isMissingTable({ code: "23505", message: "dup" })).toBe(false);
    expect(isMissingTable({ message: "boom" })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
    expect(isMissingTable(undefined)).toBe(false);
  });
});

describe("listOutcomes", () => {
  it("returns only this organisation's records for this engagement, newest first", async () => {
    const { client, calls } = fakeClient({ adeetie_outcome_records: RECORDS });
    const { rows, missingTable } = await listOutcomes(client, ORG, ENG);
    expect(missingTable).toBe(false);
    expect(rows.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(calls[0]!.eq).toEqual({ engagement_id: ENG, organization_id: ORG });
    expect(calls[0]!.order).toEqual(["occurred_on", "created_at"]);
  });

  it("never returns another organisation's record, even for the same engagement id", async () => {
    const { client } = fakeClient({ adeetie_outcome_records: RECORDS });
    const { rows } = await listOutcomes(client, "org-b", ENG);
    expect(rows.map((r) => r.id)).toEqual(["r3"]);
  });

  it("reports a missing table instead of failing, so the page shows a notice before the migration is applied", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "PGRST205", message: "x" } });
    expect(await listOutcomes(client, ORG, ENG)).toEqual({ rows: [], missingTable: true });
  });

  it("still throws any other database error", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "XX000", message: "disk on fire" } });
    await expect(listOutcomes(client, ORG, ENG)).rejects.toThrow("disk on fire");
  });
});

describe("findSanctionedLoan", () => {
  const sanction = (over: Row): Row => ({
    id: "s1",
    organization_id: ORG,
    engagement_id: ENG,
    record_type: "loan_sanction",
    outcome: "sanctioned",
    supersedes_id: null,
    document_id: "d1",
    occurred_on: "2027-01-10",
    created_at: "2027-01-10T10:00:00Z",
    amount_inr: 2_00_00_000,
    rate_pct: 9.5,
    reference_no: "SAN/118",
    ...over,
  });

  it("returns the recorded terms for this engagement", async () => {
    const { client } = fakeClient({ adeetie_outcome_records: [sanction({})] });
    expect(await findSanctionedLoan(client, ORG, ENG)).toEqual({
      recordId: "s1",
      amountInr: 2_00_00_000,
      ratePct: 9.5,
      occurredOn: "2027-01-10",
      referenceNo: "SAN/118",
    });
  });

  it("never reads another organisation's or engagement's sanction", async () => {
    const { client } = fakeClient({
      adeetie_outcome_records: [sanction({ organization_id: "org-b" }), sanction({ id: "s2", engagement_id: "eng-2" })],
    });
    expect(await findSanctionedLoan(client, ORG, ENG)).toBeNull();
  });

  it("is null before the migration is applied, so a calculation still runs", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "42P01", message: "x" } });
    expect(await findSanctionedLoan(client, ORG, ENG)).toBeNull();
  });

  it("fails on any other database error rather than skipping the sanctioned-loan checks", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "XX000", message: "disk on fire" } });
    await expect(findSanctionedLoan(client, ORG, ENG)).rejects.toThrow("disk on fire");
  });
});

describe("findOutcome and isOutcomeCorrected", () => {
  it("finds a record only inside its own organisation and engagement", async () => {
    const { client } = fakeClient({ adeetie_outcome_records: RECORDS });
    expect((await findOutcome(client, ORG, ENG, "r1"))?.id).toBe("r1");
    expect(await findOutcome(client, "org-b", ENG, "r1")).toBeNull();
    expect(await findOutcome(client, ORG, "eng-2", "r1")).toBeNull();
    expect(await findOutcome(client, ORG, ENG, "missing")).toBeNull();
  });

  it("knows a record has been corrected", async () => {
    const { client, calls } = fakeClient({ adeetie_outcome_records: RECORDS });
    expect(await isOutcomeCorrected(client, ORG, ENG, "r1")).toBe(true);
    expect(await isOutcomeCorrected(client, ORG, ENG, "r2")).toBe(false);
    expect(calls[0]!.eq).toEqual({ supersedes_id: "r1", engagement_id: ENG, organization_id: ORG });
  });
});

describe("the letter", () => {
  const DOCS: Row[] = [
    { id: "d1", organization_id: ORG, engagement_id: ENG, original_filename: "approval.pdf", created_at: "2026-10-02" },
    { id: "d2", organization_id: ORG, engagement_id: "eng-2", original_filename: "other.pdf", created_at: "2026-10-03" },
    { id: "d3", organization_id: "org-b", engagement_id: ENG, original_filename: "theirs.pdf", created_at: "2026-10-04" },
  ];

  it("accepts a document of this engagement and refuses one from another engagement or firm", async () => {
    const { client } = fakeClient({ documents: DOCS });
    expect(await documentInEngagement(client, ORG, ENG, "d1")).toBe(true);
    expect(await documentInEngagement(client, ORG, ENG, "d2")).toBe(false);
    expect(await documentInEngagement(client, ORG, ENG, "d3")).toBe(false);
    expect(await documentInEngagement(client, ORG, ENG, "nope")).toBe(false);
  });

  it("offers only this engagement's documents to choose from", async () => {
    const { client } = fakeClient({ documents: DOCS });
    expect(await listLetterCandidates(client, ORG, ENG)).toEqual([{ id: "d1", filename: "approval.pdf" }]);
  });

  it("counts the records that cite a document, within the organisation", async () => {
    const { client } = fakeClient({ adeetie_outcome_records: RECORDS });
    expect(await countOutcomesCitingDocument(client, ORG, "d1")).toBe(1);
    expect(await countOutcomesCitingDocument(client, "org-b", "d1")).toBe(0);
    expect(await countOutcomesCitingDocument(client, ORG, "d-none")).toBe(0);
  });

  it("counts none before the table exists, so removing a document keeps working", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "42P01", message: "x" } });
    expect(await countOutcomesCitingDocument(client, ORG, "d1")).toBe(0);
  });

  it("does not swallow a real error while counting", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "XX000", message: "boom" } });
    await expect(countOutcomesCitingDocument(client, ORG, "d1")).rejects.toThrow("boom");
  });
});

describe("insertOutcome", () => {
  const input: OutcomeInput = {
    recordType: "loan_sanction",
    outcome: "sanctioned",
    occurredOn: "2026-11-02",
    issuer: "UCO Bank",
    referenceNo: "UCO/1",
    amountInr: 2_500_000,
    ratePct: 9.5,
  };

  it("writes every column, with the organisation and recorder from the session and not from the input", async () => {
    const { client, calls } = fakeClient({});
    const row = await insertOutcome(client, { organizationId: ORG, engagementId: ENG, recordedBy: "user-1", input });
    expect(calls[0]!.inserted).toMatchObject({
      organization_id: ORG,
      engagement_id: ENG,
      record_type: "loan_sanction",
      outcome: "sanctioned",
      occurred_on: "2026-11-02",
      issuer: "UCO Bank",
      reference_no: "UCO/1",
      document_id: null,
      amount_inr: 2_500_000,
      rate_pct: 9.5,
      period_label: null,
      note: null,
      supersedes_id: null,
      recorded_by: "user-1",
    });
    expect(row.id).toBe("new-id");
  });

  it("writes null for every field that was not given", async () => {
    const { client, calls } = fakeClient({});
    await insertOutcome(client, {
      organizationId: ORG,
      engagementId: ENG,
      recordedBy: "u",
      input: { recordType: "completion_notice", outcome: "notified", occurredOn: "2026-11-02", issuer: "Satluj Castings", documentId: "d1" },
    });
    const w = calls[0]!.inserted!;
    for (const col of ["reference_no", "amount_inr", "rate_pct", "period_label", "note", "supersedes_id"]) expect(w[col]).toBeNull();
    expect(w.document_id).toBe("d1");
  });

  it("says a correction raced with another, in plain words", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "23505", message: "duplicate key value violates unique constraint" } });
    await expect(insertOutcome(client, { organizationId: ORG, engagementId: ENG, recordedBy: "u", input })).rejects.toThrow(
      /Someone corrected that record first/
    );
  });

  it("says a vanished letter is gone, in plain words", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "23503", message: "violates foreign key" } });
    await expect(insertOutcome(client, { organizationId: ORG, engagementId: ENG, recordedBy: "u", input })).rejects.toThrow(
      /no longer exists/
    );
  });

  it("says a refused tenant check does not fit, without showing the database message", async () => {
    const { client } = fakeClient(
      {},
      { table: "adeetie_outcome_records", error: { code: "23514", message: "adeetie_outcome_records: engagement e does not belong to organization o" } }
    );
    const err = await insertOutcome(client, { organizationId: ORG, engagementId: ENG, recordedBy: "u", input }).catch((e) => e);
    expect(err).toBeInstanceOf(OutcomeError);
    expect(err.message).toMatch(/does not fit this engagement/);
    expect(err.message).not.toMatch(/organization o/);
  });

  it("lets any other database error through as an ordinary error, which the route will not show", async () => {
    const { client } = fakeClient({}, { table: "adeetie_outcome_records", error: { code: "XX000", message: "disk on fire" } });
    const err = await insertOutcome(client, { organizationId: ORG, engagementId: ENG, recordedBy: "u", input }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(OutcomeError);
  });
});
