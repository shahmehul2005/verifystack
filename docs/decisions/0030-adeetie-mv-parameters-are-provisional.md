# 0030. The M&V parameters are held in one versioned, provisional config
- Status: Accepted
- Date: 2026-11-29
## Context
The M&V step compares two measured specific energy consumptions and tests the saving against
10%. The Implementation Guidelines, section 18, p. 16, say "BEE will issue separate procedures
for the M&V process." That procedure is not held. What the two guideline documents do say:
- 10% minimum saving, achieved and sustained "during the scheme period" (OG Eligibility (v);
  IG 8.4).
- The 10% is measured "at the boundary conditions of the equipment/technologies" (IG 8.4).
- Subvention is reimbursed quarterly (IG 8.4). MRV is "on a regular basis" (OG Implementation
  Process (xi)).
No document gives a number of periods that makes a saving "sustained".
In the code the parameters were scattered and partly unstated:
- The 10% was defined three times: `ADEETIE_MIN_SAVINGS_PCT` (`calc/sec.ts`),
  `MIN_ENERGY_SAVINGS_PCT` (`packs/adeetie/scheme.ts`) and each pack's `sec_config`.
- The report wrote "fewer than two" periods as a literal, with no source.
- The saving is measured on whole-plant SEC. The guidelines measure at the equipment boundary.
  Nothing in the product said so.
- The report's "measurement periods observed at or above the threshold" counted every
  post-implementation run, whether or not it cleared the threshold.
- A screen said the 10% was "taken from the BEE ADEETIE scheme description", which was true
  before the guidelines were read and is no longer.
## Decision
1. **One config, `backend/domain/adeetie/mvConfig.ts`.** It holds the three parameters, each with
   a value, a status and a source. Status is `guideline` (a document states it) or
   `product_default` (the product chose it and no document does).
   - minimum saving: 10%, `guideline` (OG Eligibility (v); IG 8.4).
   - boundary: whole plant, `product_default`. The note says that IG 8.4 measures at the equipment
     boundary and what that can change.
   - sustained: 2 post-implementation runs, `product_default`. No source exists.
2. **The whole set is provisional.** `MV_CONFIG_STATUS` is `provisional`. It changes only when
   BEE's procedure is held and a named reviewer has read the parameters against it. Code alone
   does not make it final.
3. **It is versioned.** `MV_CONFIG_VERSION` is 0.1.0. Any change to a value, a status or the
   boundary bumps it, with a CHANGELOG entry. The version is printed on the M&V report.
4. **The old constants read from it.** `ADEETIE_MIN_SAVINGS_PCT` and `MIN_ENERGY_SAVINGS_PCT` now
   take their value from the config, and a test asserts they and every ADEETIE pack agree. The
   value is still 10.
5. **Disclosure, not a formula.** The M&V report opens with a provisional block that lists the
   three parameters and what is not settled. It prints the config version in its reproducibility
   record. The savings gate on the engagement page and the AD-SAV001 finding for a missed
   threshold say the parameters are provisional.
6. **The report says what it counts.** It now prints "Post-implementation SEC runs recorded" and a
   statement that it counts runs and does not test each against the threshold. The old wording
   claimed more.
7. **Not changed.** No SEC or saving is computed differently. The savings arithmetic, the
   comparability checks and the threshold value are as before. No SEC engine bump: no output
   changes. No pack version bump, for the reason in ADR 0027, point 3.
## Consequences
- A reader can see, on the report and on screen, which M&V parameters were applied and that they
  are not BEE's.
- A report printed today and one printed after a config change carry different versions. A report
  is produced on demand from the stored runs, so the version is the one in force when it was
  produced, not when the runs were made. The runs themselves record the SEC engine version.
- The whole-plant boundary stays. A reviewer, or BEE's procedure, may require equipment-boundary
  measurement. That is a method change and needs its own decision and an engine version bump.
- "Two runs" remains the product's own number. It is a floor to avoid calling a single run
  "sustained", not a scheme rule. It also counts runs, not distinct periods.
- Who commissions the M&V auditor (BEE under IG 15(g) and 18, the MSME under Annexure IV) is
  still open in the register. This change does not settle it.
