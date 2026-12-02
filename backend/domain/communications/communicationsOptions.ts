/** Client-safe kinds of recorded communication with the entity (no Node imports). */
export const COMMUNICATION_KINDS = [
  "team_notified",
  "plan_issued",
  "opening_meeting",
  "interview",
  "closing_meeting",
  "call",
  "email",
  "draft_report_issued",
  "factual_comments",
  "other",
] as const;
export type CommunicationKind = (typeof COMMUNICATION_KINDS)[number];

export const COMMUNICATION_LABEL: Record<CommunicationKind, string> = {
  team_notified: "Team roles sent to the entity",
  plan_issued: "Verification plan issued",
  opening_meeting: "Opening meeting",
  interview: "Interview",
  closing_meeting: "Closing meeting",
  call: "Call",
  email: "Email or letter",
  draft_report_issued: "Draft report issued for factual review",
  factual_comments: "Entity's factual comments on the draft",
  other: "Other",
};

/** Where each kind comes from. CCTS first, ISO where CCTS is silent (ADR 0029). */
export const COMMUNICATION_BASIS: Record<CommunicationKind, string> = {
  team_notified: "CCTS Detailed Procedure 6(7)",
  plan_issued: "ISO 14064-3:2006 4.4.2",
  opening_meeting: "ISO 14064-3:2006 A.2.4.5.4",
  interview: "CCTS Detailed Procedure 6(8)(viii), 6(10)",
  closing_meeting: "CCTS Detailed Procedure 6(16)(iii)",
  call: "CCTS Detailed Procedure 6(16)(iii)",
  email: "CCTS Detailed Procedure 6(16)(iii)",
  draft_report_issued: "ISO 14064-3:2006 A.2.9.1.3",
  factual_comments: "ISO 14064-3:2006 A.2.9.1.3",
  other: "CCTS Detailed Procedure 6(16)(iii)",
};
