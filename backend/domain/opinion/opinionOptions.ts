/** Client-safe opinion options (no Node imports). See ./opinion.ts. */
export const OPINION_TYPES = ["unmodified", "modified", "adverse", "disclaimer"] as const;
export type OpinionType = (typeof OPINION_TYPES)[number];

export const OPINION_LABEL: Record<OpinionType, string> = {
  unmodified: "Unmodified (positive)",
  modified: "Modified",
  adverse: "Adverse",
  disclaimer: "Disclaimer of opinion",
};

export const MIN_REASONS_CHARS = 30;
