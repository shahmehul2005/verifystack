import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@verifystack/backend/lib/supabase/types";

vi.mock("server-only", () => ({}));

import { deleteCredential, insertCredential, listCredentials } from "./firmCredentials";

type Row = Record<string, unknown>;

/** A stand-in for the query builder that records filters and applies `eq` to an in-memory table. */
function fakeClient(rows: Row[], failure?: { code?: string; message: string }) {
  const calls: { op: string; eq: Record<string, unknown>; values?: Row }[] = [];
  const client = {
    from() {
      const call: (typeof calls)[number] = { op: "select", eq: {} };
      calls.push(call);
      const preds: Array<(r: Row) => boolean> = [];
      const b: Record<string, unknown> = {};
      const result = () => {
        if (failure) return { data: null, error: failure };
        if (call.op === "insert") return { data: { id: "new", ...call.values }, error: null };
        const hit = rows.filter((r) => preds.every((p) => p(r)));
        return { data: hit, error: null };
      };
      b.select = () => b;
      b.order = () => b;
      b.eq = (col: string, val: unknown) => {
        call.eq[col] = val;
        preds.push((r) => r[col] === val);
        return b;
      };
      b.insert = (values: Row) => {
        call.op = "insert";
        call.values = values;
        return b;
      };
      b.delete = () => {
        call.op = "delete";
        return b;
      };
      b.single = () => Promise.resolve(result());
      b.then = (resolve: (r: unknown) => unknown) => Promise.resolve(result()).then(resolve);
      return b;
    },
  } as unknown as SupabaseClient<Database>;
  return { client, calls };
}

const ROWS: Row[] = [
  { id: "a", organization_id: "org-a", kind: "bee_empanelment" },
  { id: "b", organization_id: "org-b", kind: "bee_empanelment" },
];

describe("firm credentials data", () => {
  it("lists only this firm's credentials", async () => {
    const { client, calls } = fakeClient(ROWS);
    const r = await listCredentials(client, "org-a");
    expect(r.rows.map((x) => x.id)).toEqual(["a"]);
    expect(r.missingTable).toBe(false);
    expect(calls[0]!.eq).toEqual({ organization_id: "org-a" });
  });

  it("reports a missing table instead of failing, before migration 0032", async () => {
    const { client } = fakeClient([], { code: "PGRST205", message: "x" });
    expect(await listCredentials(client, "org-a")).toEqual({ rows: [], missingTable: true });
  });

  it("throws any other database error", async () => {
    const { client } = fakeClient([], { code: "XX000", message: "boom" });
    await expect(listCredentials(client, "org-a")).rejects.toThrow("boom");
  });

  it("writes the organisation and author from the caller, not the input", async () => {
    const { client, calls } = fakeClient([]);
    await insertCredential(client, {
      organizationId: "org-a",
      recordedBy: "user-1",
      input: {
        kind: "bee_empanelment",
        referenceNo: "BEE/1",
        issuer: "BEE",
        validFrom: "2025-04-01",
      },
    });
    expect(calls[0]!.values).toMatchObject({
      organization_id: "org-a",
      recorded_by: "user-1",
      valid_until: null,
      scope_note: null,
    });
  });

  it("deletes only within the firm and says when nothing matched", async () => {
    const { client, calls } = fakeClient(ROWS);
    expect((await deleteCredential(client, "org-a", "a"))?.id).toBe("a");
    expect(calls[0]!.eq).toEqual({ id: "a", organization_id: "org-a" });
    expect(await deleteCredential(fakeClient(ROWS).client, "org-a", "b")).toBeNull();
  });
});
