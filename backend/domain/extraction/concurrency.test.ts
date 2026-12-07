import { describe, expect, it } from "vitest";
import { HOST_DOWN_KINDS, extractConcurrency } from "./concurrency";

describe("extractConcurrency", () => {
  it("sends one page at a time unless the deployment says otherwise", () => {
    expect(extractConcurrency({})).toBe(1);
    expect(extractConcurrency({ EXTRACTOR_PAGE_CONCURRENCY: "3" })).toBe(3);
  });

  it("ignores a value that is not a whole number from 1 to 8", () => {
    for (const v of ["0", "9", "2.5", "many", ""]) expect(extractConcurrency({ EXTRACTOR_PAGE_CONCURRENCY: v })).toBe(1);
  });
});

describe("HOST_DOWN_KINDS", () => {
  it("treats a host that did not answer as retryable, and nothing about the document", () => {
    expect([...HOST_DOWN_KINDS].sort()).toEqual(["timeout", "unavailable"]);
  });
});
