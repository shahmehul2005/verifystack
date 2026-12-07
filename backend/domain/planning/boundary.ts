/**
 * The plant's gate-to-gate boundary diagram, kept with the verification plan.
 *
 * The CCTS monitoring plan defines the gate-to-gate boundary first and fixes it for the
 * trajectory period, with a source-stream diagram (Monitoring Plan template s.5.6.2;
 * boundary changes need BEE approval before they are reflected). The verifier plans
 * against that diagram. It is stored as an ordinary evidence document under a reserved
 * slot, so it keeps its SHA-256 and audit trail, and is never sent for extraction.
 */
export const BOUNDARY_DIAGRAM_SLOT = "boundary_diagram";

/** File types a diagram may be: a page the app can show. */
export const BOUNDARY_DIAGRAM_ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";

/** Slots that are not pack evidence slots but are allowed on upload. */
export const RESERVED_SLOTS: ReadonlySet<string> = new Set([BOUNDARY_DIAGRAM_SLOT]);
