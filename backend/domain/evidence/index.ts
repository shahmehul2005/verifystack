/**
 * Canonical Evidence — public surface.
 *
 * Import types from here, not directly from types.ts or operations.ts, so
 * the internal module structure can be refactored without changing consumers.
 */

export type {
  CanonicalEvidenceValue,
  CevExtractionMethod,
  CevPeriodKind,
  CevState,
  CevAggregationMethod,
  CevBbox,
  CevActiveSummary,
  CevCorroborationGroup,
  CreateCevFromExtraction,
  CreateCevFromProposal,
  AcceptCevInput,
  CorrectCevInput,
  RejectCevInput,
  WithdrawCevInput,
} from "./types";

export { effectiveValue } from "./types";

export {
  createCevFromExtraction,
  createCevFromProposal,
  acceptCanonicalEvidenceValue,
  correctCanonicalEvidenceValue,
  rejectCanonicalEvidenceValue,
  withdrawCanonicalEvidenceValue,
} from "./operations";

