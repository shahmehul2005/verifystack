import { describe, expect, it } from "vitest";
import { saveCalendarReadings, type CalendarReadingParams } from "./calendarStore";

/** A Supabase stub that records calls. `failValue` makes any insert holding that value fail. */
function stub(failValue?: number) {
  const inserts: unknown[][] = [];
  let engagementLookups = 0;
  let id = 0;
  const client = {
    from(table: string) {
      if (table === "engagements") {
        const q = {
          select: () => q,
          eq: () => q,
          maybeSingle: async () => {
            engagementLookups++;
            return { data: { compliance_year: "FY2025-26" }, error: null };
          },
        };
        return q;
      }
      return {
        insert(rows: unknown) {
          const list = Array.isArray(rows) ? rows : [rows];
          inserts.push(list);
          const bad = failValue !== undefined && list.some((r) => (r as { value_numeric: number }).value_numeric === failValue);
          const result = bad
            ? { data: null, error: { message: "check constraint violated" } }
            : { data: list.map(() => ({ id: `row-${++id}` })), error: null };
          return {
            select: () => ({
              ...result,
              single: async () => (bad ? result : { data: result.data![0], error: null }),
              then: (resolve: (v: typeof result) => unknown) => resolve(result),
            }),
          };
        },
      };
    },
  };
  return { client: client as never, inserts, lookups: () => engagementLookups };
}

const reading = (i: number, over: Partial<CalendarReadingParams> = {}): CalendarReadingParams => ({
  engagementId: "eng-1",
  organizationId: "org-1",
  streamKey: "coal_quantity",
  monthKey: "2025-04",
  readingDate: `2025-04-${String((i % 28) + 1).padStart(2, "0")}`,
  sourceType: "sourcing",
  valueNumeric: 1000 + i,
  documentId: "doc-1",
  ...over,
});

describe("saveCalendarReadings", () => {
  it("saves a daily workbook in a few inserts, in order", async () => {
    const s = stub();
    const list = Array.from({ length: 1200 }, (_, i) => reading(i));
    const res = await saveCalendarReadings(s.client, list, 500);
    expect(s.inserts.map((c) => c.length)).toEqual([500, 500, 200]);
    expect(res.every((r) => r.ok)).toBe(true);
    expect(res[0]!.id).toBe("row-1");
    expect(res[1199]!.id).toBe("row-1200");
  });

  it("retries a refused chunk row by row so only the bad reading fails", async () => {
    const s = stub(1003);
    const res = await saveCalendarReadings(s.client, Array.from({ length: 5 }, (_, i) => reading(i)), 10);
    expect(res.map((r) => r.ok)).toEqual([true, true, true, false, true]);
    expect(res[3]!.error).toMatch(/constraint/);
  });

  it("reports readings it cannot build without sending them, and looks the year up once", async () => {
    const s = stub();
    const res = await saveCalendarReadings(s.client, [
      reading(0, { streamKey: "no_such_stream" }),
      reading(1, { monthKey: "annual", readingDate: null }),
      reading(2, { monthKey: "annual", readingDate: null }),
    ]);
    expect(res[0]).toMatchObject({ ok: false, error: expect.stringMatching(/Unknown stream/) });
    expect(res[1]!.ok && res[2]!.ok).toBe(true);
    expect(s.lookups()).toBe(1);
    expect(s.inserts).toHaveLength(1);
  });
});
