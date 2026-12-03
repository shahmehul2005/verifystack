# 0027. The ADEETIE stage list follows the guidelines, and ids are only ever added

- Status: Accepted
- Date: 2026-11-29

## Context

The ADEETIE stage tracker (`domain/stages/stages.ts`) was taken from the DFD: expression of
interest, IGEA, DPR draft, DPR review, DPR final, loan, M&V, closed. The two Ministry of Power
documents are now held and read (regulatory register, section 1). The Implementation Guidelines,
section 15, give the sequence: EoI, IGEA, DPR, DPR approval, loan application and sanction,
implementation, M&V, release of interest subvention. The Operational Guidelines describe the same
order. The list differed in three ways:

- It had no stage for the committee's approval of the DPR. The guidelines put the loan after it.
- It had no implementation stage, between the loan and M&V.
- It went from M&V to closed. The guidelines put the M&V report's approval, and then the release
  of the subvention, in between.

Stage ids are plain text. They are stored in `engagements.stage` and in
`engagement_stage_events.from_stage` and `to_stage`, and the stage route accepts any id up to
60 characters. `loadPack` serves the stage list from code by pack id. It does not use the pack
version stored on an engagement, and a trigger makes that stored version immutable.

## Decision

The list follows the guidelines' sequence:

`EOI, IGEA, DPR_DRAFT, DPR_REVIEW, DPR_FINAL, DPR_APPROVED, LOAN, IMPLEMENTATION, MV,
MV_ACCEPTED, SUBVENTION, CLOSED`

1. **Ids are inserted, never renamed or removed.** The eight existing ids keep their spelling and
   their order relative to each other. `DPR_APPROVED`, `IMPLEMENTATION`, `MV_ACCEPTED` and
   `SUBVENTION` are new. A test pins the old ids and their order. This needs no migration and
   leaves every stored row valid.
2. **The new stages carry no `phase`.** They record a decision or an event that belongs to someone
   else: the committee, the lender, the MSME, BEE. The firm can close its own DPR pass, which moves
   the engagement into the M&V phase, before the committee has decided. A phase on these stages
   would then show a mismatch hint that is not a mismatch. Only the stages where the firm does the
   work keep one.
3. **The pack version is not bumped.** CONTRIBUTING says to bump a pack's version when its
   contents change, because a run records the version it ran under. A stage list cannot change a
   calculation, a rule or a result. The stored version is not read when the list is loaded, so a
   bump would not identify which list an engagement saw. It would also change the seeded pack rows
   and fixtures for no reproducibility gain. If stage ids are ever allowed to gate calculation or
   sign-off, this decision must be revisited, because the list would then affect results.
4. **The tracker stays advisory.** Moving a stage still unlocks and locks nothing. Enforcing a step
   where a recorded document proves it is a separate change, made in
   [ADR 0031](0031-adeetie-stage-moves-need-recorded-proof.md): five stages now need their record.

## Consequences

- An engagement keeps its stored stage and its history. Only what comes next changes:
  - at `DPR_FINAL`, the next stage is now `DPR_APPROVED`, not `LOAN`;
  - at `LOAN`, it is `IMPLEMENTATION`, not `MV`;
  - at `MV`, it is `MV_ACCEPTED`, not `CLOSED`;
  - a `CLOSED` engagement stays closed.
  Stages still move one step at a time, so an engagement already past one of the new points must
  step through it. Nothing is lost, but it is more clicks. Moving back needs a reason, as before.
- The change takes effect for existing engagements as soon as it is deployed, because the list is
  read from code.
- The three firm-side DPR stages (draft, review, final) are kept because their ids are stored. Their
  meaning against the guidelines is not settled. The guidelines have the agency prepare the DPR and
  the committee approve it. Whether "review" and "final" are the firm's own steps, or stand for
  the committee's, is left to the domain reviewer. The reading used here is that they are the
  firm's, and that approval is a separate outcome.
- The new stages are labels. The committee's letter, the loan sanction, the completion notice, the
  M&V acceptance and the subvention claim are stored as outcome records
  ([ADR 0028](0028-adeetie-outcome-records.md)), but a record does not move or unlock a stage.
- The stage tracker shows twelve steps. The stepper keeps a minimum width and scrolls
  sideways on a narrow screen.
- The stage list has not been verified by a named person. It is taken from the guidelines'
  section 15 and is recorded as such in the regulatory register.
