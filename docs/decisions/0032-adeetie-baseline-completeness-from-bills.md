# 0032. AD-TS001 reads the months that accepted electricity bills cover
- Status: Accepted
- Date: 2026-12-01
## Context
Four ADEETIE rules had no input in the app. The run route passed them empty lists:
AD-TS001 (baseline year complete), AD-EB001 (billed against metered energy), AD-CAL001 (meter
calibration valid) and the claim check in AD-ELG005. Their tests pass on hand-built input, and
the synthetic Foundry data set plants a defect for each, so a defect in the data showed nothing in
the app.
Reading the code to wire them showed how much of the input does not exist:
- **Months.** Accepted electricity-bill facts carry their billing period, but only as separate
  facts of the same document. Nothing grouped them by month.
- **Sub-meter energy.** No ADEETIE document type or schema holds it.
- **Calibration.** `calibration_certificate` is an upload-and-slot type with no extraction
  schema, so no accepted fact carries a calibration date.
- **Claimed subvention.** No engagement field holds it.
- **Registry.** The canonical-key registry that gives facts a period (`domain/registry`) exists
  for the cement pack only.
Separately, `loadCommittedFactsForEngagement` adds up all facts that share a path. It does that
without checking period, unit or overlap, and its cement logic hard-codes the dates 2023-04-01 to
2024-03-31. For an ADEETIE engagement with several bills, the energy used by a run is therefore a
plain sum of whatever was accepted. That path is another workstream's and is not changed here. It
is recorded in the register as a risk.
## Decision
1. **Wire only what the app already holds: AD-TS001, from accepted electricity bills.**
   - `baselineMonths.ts` places each bill in a month from its printed period. Up to 45 days: the
     month holding most of the days, a tie to the later month. Longer: every month holding at
     least 15 days. A bill with no readable accepted period is returned as unplaced, not guessed.
   - `adeetieEvidence.ts` reads the engagement's electricity-bill documents that feed the baseline
     (the IGEA phase or no phase) and their accepted facts. It filters by organisation and
     engagement, writes nothing, and fails on a database error rather than report no bills.
   - The run route does this on a baseline run of an ADEETIE engagement and gives the months to
     the rule. The expected months are those of the compliance year, as a financial year.
2. **A new optional rule input, `baselineMonths`.** AD-TS001 reads it before `energyBalance`.
   Supplying it does not make AD-EB001 say that no metered figure was recorded, which it would if
   the bill months were passed as the energy balance. Existing callers are unaffected.
3. **Only for an engagement evidenced by monthly bills.** If no accepted bill can be placed in a
   month, the energy may come from an annual figure, and every month would wrongly read as
   missing. The check is then skipped, not failed.
4. **Baseline runs only.** A post-implementation run does not judge the baseline year again.
5. **Not wired, and why.**
   - AD-EB001 needs a sub-meter source. None exists.
   - AD-CAL001 needs a calibration register. None exists.
   - The AD-ELG005 claim check needs a claimed-subvention field. None exists.
   Each needs a new input (a table, a column or an extraction schema) and, for the first three
   forms, a migration. That is a separate decision.
6. **No calculation changes.** Nothing here touches a SEC, a threshold or a stored fact. The
   finding AD-TS001 already existed with its text and severity (block). It now appears when bills
   are missing a month.
## Consequences
- A baseline with a missing monthly bill now blocks with the months named. The synthetic
  `missing_month` variant is testable once its bills are uploaded, extracted and accepted, with
  their billing periods accepted too.
- A bill whose period was not accepted is treated as covering no month. The finding says months
  are missing. The reviewer fixes it by accepting the period fields. The finding does not say the
  period is the cause, which would help. A later change could list unplaced bills.
- The rule counts a month covered by any placed bill. It does not check that the bill's energy is
  complete, or that two bills for one month are not duplicates.
- An engagement whose energy is a single annual figure is not checked for months. That is
  deliberate (point 3), and means a real gap in annual-figure evidence is not caught here.
- The check is only as good as the extracted billing period. A misread date can place a bill in
  the wrong month. The Workbench shows the period for review.
