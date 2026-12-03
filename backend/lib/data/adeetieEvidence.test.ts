import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@verifystack/backend/lib/supabase/types";

vi.mock("server-only", () => ({}));

import { loadBaselineBillMonths } from "./adeetieEvidence";

const ORG = "org-a";
const ENG = "eng-1";

type Row = Record<string, unknown>;

/** In-memory stand-in for the query builder: `eq` and `in` filters over plain tables. */
function fakeClient(tables: Record<string, Row[]>, failTable?: string) {
  const calls: { table: string; filters: string[] }[] = [];
  const client = {
    from(table: string) {
      const call = { table, filters: [] as string[] };
      calls.push(call);
      const preds: Array<(r: Row) => boolean> = [];
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = (col: string, val: unknown) => {
        call.filters.push(`${col}=${String(val)}`);
        preds.push((r) => r[col] === val);
        return b;
      };
      b.in = (col: string, vals: unknown[]) => {
        call.filters.push(`${col} in (${vals.length})`);
        preds.push((r) => vals.includes(r[col]));
        return b;
      };
      b.then = (resolve: (r: unknown) => unknown) =>
        Promise.resolve(
          failTable === table
            ? { data: null, error: { message: "boom" } }
            : { data: (tables[table] ?? []).filter((r) => preds.every((p) => p(r))), error: null }
        ).then(resolve);
      return b;
    },
  } as unknown as SupabaseClient<Database>;
  return { client, calls };
}

const doc = (id: string, over: Row = {}): Row => ({
  id,
  organization_id: ORG,
  engagement_id: ENG,
  doc_type: "electricity_bill",
  adeetie_phase: null,
  ...over,
});
const fact = (id: string, documentId: string, field_path: string, value_json: unknown, over: Row = {}): Row => ({
  id,
  organization_id: ORG,
  engagement_id: ENG,
  document_id: documentId,
  field_path,
  value_json,
  ...over,
});
/** The three accepted facts of one monthly bill. */
const billFacts = (docId: string, start: string, end: string, kwh = 100_000): Row[] => [
  fact(`${docId}-e`, docId, "electricity.activeEnergy", kwh),
  fact(`${docId}-s`, docId, "billingPeriodStart", start),
  fact(`${docId}-d`, docId, "billingPeriodEnd", end),
];

describe("loadBaselineBillMonths", () => {
  it("places each accepted bill in its month and names the facts", async () => {
    const { client } = fakeClient({
      documents: [doc("d1"), doc("d2")],
      facts: [...billFacts("d1", "2024-04-01", "2024-04-30"), ...billFacts("d2", "2024-05-01", "2024-05-31")],
    });
    const r = await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25");
    expect(r.present).toEqual(["2024-04", "2024-05"]);
    expect(r.expectedMonths).toHaveLength(12);
    expect(r.factIds.sort()).toEqual(["d1-d", "d1-e", "d1-s", "d2-d", "d2-e", "d2-s"]);
    expect(r.unplaced).toEqual([]);
  });

  it("reads the period when the stored path carries a prefix and the value is wrapped", async () => {
    const { client } = fakeClient({
      documents: [doc("d1")],
      facts: [
        fact("a", "d1", "electricity.activeEnergy", { value: 1 }),
        fact("b", "d1", "electricity.billingPeriodStart", { value: "2024-06-01" }),
        fact("c", "d1", "electricity.billingPeriodEnd", { value: "2024-06-30" }),
      ],
    });
    expect((await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25")).present).toEqual(["2024-06"]);
  });

  it("leaves a bill with no accepted period unplaced", async () => {
    const { client } = fakeClient({
      documents: [doc("d1"), doc("d2")],
      facts: [...billFacts("d1", "2024-04-01", "2024-04-30"), fact("x", "d2", "electricity.activeEnergy", 5)],
    });
    const r = await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25");
    expect(r.present).toEqual(["2024-04"]);
    expect(r.unplaced).toEqual(["d2"]);
  });

  it("ignores documents that are not electricity bills", async () => {
    const { client } = fakeClient({
      documents: [doc("d1"), doc("d2", { doc_type: "fuel_consumption_record" })],
      facts: [...billFacts("d1", "2024-04-01", "2024-04-30"), ...billFacts("d2", "2024-05-01", "2024-05-31")],
    });
    expect((await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25")).present).toEqual(["2024-04"]);
  });

  it("keeps post-implementation bills out of the baseline", async () => {
    const { client } = fakeClient({
      documents: [doc("d1", { adeetie_phase: "IGEA" }), doc("d2", { adeetie_phase: "MV" })],
      facts: [...billFacts("d1", "2024-04-01", "2024-04-30"), ...billFacts("d2", "2024-05-01", "2024-05-31")],
    });
    expect((await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25")).present).toEqual(["2024-04"]);
  });

  it("never reads another organisation's or engagement's bills", async () => {
    const { client, calls } = fakeClient({
      documents: [doc("d1"), doc("d9", { organization_id: "org-b" }), doc("d8", { engagement_id: "eng-2" })],
      facts: [
        ...billFacts("d1", "2024-04-01", "2024-04-30"),
        ...billFacts("d9", "2024-05-01", "2024-05-31").map((f) => ({ ...f, organization_id: "org-b" })),
        ...billFacts("d8", "2024-06-01", "2024-06-30").map((f) => ({ ...f, engagement_id: "eng-2" })),
      ],
    });
    const r = await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25");
    expect(r.present).toEqual(["2024-04"]);
    for (const c of calls) {
      expect(c.filters).toContain(`organization_id=${ORG}`);
      expect(c.filters).toContain(`engagement_id=${ENG}`);
    }
  });

  it("returns nothing placed, and skips the facts read, when there are no bills", async () => {
    const { client, calls } = fakeClient({ documents: [] });
    const r = await loadBaselineBillMonths(client, ORG, ENG, "FY2024-25");
    expect(r.present).toEqual([]);
    expect(r.billCount).toBe(0);
    expect(calls.map((c) => c.table)).toEqual(["documents"]);
  });

  it("has no expected months when the compliance year is not a financial year", async () => {
    const { client } = fakeClient({ documents: [] });
    expect((await loadBaselineBillMonths(client, ORG, ENG, "2024")).expectedMonths).toEqual([]);
  });

  it("fails loudly on a database error instead of reporting no bills", async () => {
    await expect(loadBaselineBillMonths(fakeClient({}, "documents").client, ORG, ENG, "FY2024-25")).rejects.toThrow("boom");
    await expect(
      loadBaselineBillMonths(fakeClient({ documents: [doc("d1")] }, "facts").client, ORG, ENG, "FY2024-25")
    ).rejects.toThrow("boom");
  });
});
