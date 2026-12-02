/** Client-safe options for engagement terms (no Node imports). See ./terms.ts. */
export const ENGAGEMENT_TYPES = ["verification", "validation", "agreed_upon_procedures", "mixed"] as const;
export const ASSURANCE_LEVELS = ["reasonable", "limited"] as const;
/** Whether the quantitative threshold applies to the total, or to direct and indirect emissions separately. */
export const MATERIALITY_BASES = ["total", "per_category"] as const;
export const GHG_GASES = ["CO2", "CH4", "N2O", "HFCs", "PFCs", "SF6", "NF3"] as const;

export type EngagementType = (typeof ENGAGEMENT_TYPES)[number];
export type AssuranceLevel = (typeof ASSURANCE_LEVELS)[number];
export type MaterialityBasis = (typeof MATERIALITY_BASES)[number];

export const ENGAGEMENT_TYPE_LABEL: Record<EngagementType, string> = {
  verification: "Verification",
  validation: "Validation",
  agreed_upon_procedures: "Agreed-upon procedures",
  mixed: "Mixed engagement",
};

export const ASSURANCE_LABEL: Record<AssuranceLevel, string> = {
  reasonable: "Reasonable",
  limited: "Limited",
};
