/**
 * How hard document extraction leans on the extractor service. Pure, so it can be tested
 * without the server-only modules `runDocument.ts` imports.
 */

/**
 * Pages sent to the extractor at once. One scanned page peaks near 340 MB on the
 * service, so three at once can exhaust a 512 MB container: the host restarts it and
 * answers 502/503, which reads as "not running" while the dashboard shows it running.
 * Raise EXTRACTOR_PAGE_CONCURRENCY (1 to 8) only on a larger container.
 */
export function extractConcurrency(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.EXTRACTOR_PAGE_CONCURRENCY);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1;
}

/** Failure kinds that mean the extractor host did not answer, not that the document is unreadable. */
export const HOST_DOWN_KINDS: ReadonlySet<string> = new Set(["unavailable", "timeout"]);
