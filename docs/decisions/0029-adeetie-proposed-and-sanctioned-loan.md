# 0029. The DPR carries a proposed loan, and the lender's sanction is recorded after it
- Status: Accepted
- Date: 2026-11-29
## Context
The engagement held one loan: `loan_amount_inr`, `project_cost_inr` and
`sanctioned_interest_rate_pct`. The DPR phase listed a loan sanction letter among its inputs,
could not close without a loan amount, and the eligibility rules AD-ELG003 to AD-ELG005 tested
that one loan.
The Implementation Guidelines, section 15, put the steps in another order. The committee
approves the DPR (15(d)). The MSME then applies to a financial institution, which sanctions the
loan (15(e)). Implementation starts after the sanction. IG 8.3 prices the 75% share on "the total
project cost of approved DPR". So a DPR cannot hold a sanction letter. It holds a proposal. The
register recorded this as "Differs".
Migration 0031 and ADR 0028 added the loan sanction record, which carries the sanctioned amount
and rate and the letter.
## Decision
1. **Two loans.**
   - The **proposed loan** is what the DPR plans. It stays on the engagement, in the same three
     columns. Existing values keep their meaning as the DPR's figures, and the screens now say
     "proposed". The column `sanctioned_interest_rate_pct` and the API field
     `sanctionedInterestRatePct` keep their names, because a rename would break a deployed app
     during the migration, the bulk import headers and stored data. The code comments say what the
     name now means. It holds the interest rate the DPR assumes.
   - The **sanctioned loan** is read from the engagement's loan sanction records. No new column,
     table or migration.
2. **Which record is the sanctioned loan.** Among the loan sanction records that no later
   correction replaces, the most recent by the date on the letter, then by entry time. If it is a
   sanction, its amount and rate are the sanctioned loan. If it is a decline, there is none. A
   later decline therefore wins over an earlier sanction. A reviewer should confirm this reading.
3. **The rules run on both.** AD-ELG003 (loan range), AD-ELG004 (debt share) and AD-ELG005
   (net-rate floor) test the proposed loan always, and the sanctioned loan once recorded. Each
   finding opens with the loan it is about: "Proposed loan", "Sanctioned loan", or "Proposed and
   sanctioned loan" when the amounts and rates are equal, so an agreeing pair reports once.
   Rule ids, severities, clause references and titles are unchanged.
   - The sanctioned loan is tested against the DPR's project cost. IG 8.3 uses the cost of the
     approved DPR.
   - A missing project cost is reported once. The AD-ELG005 claim check (a claimed subvention
     above the category's entitlement) does not depend on the loan and is reported once.
4. **The sanction letter is not a DPR input.** It leaves the DPR phase inputs. The evidence slot
   stays, with a note that the letter belongs to the loan sanction record. Nothing in the code
   required the letter to close the DPR, so no gate is removed. The DPR still cannot close
   without a proposed loan amount and a project cost.
5. **Findings are produced at calculation, as before.** Recording a sanction changes the findings
   from the next calculation run. The engagement page says so. Nothing is recomputed in the
   background. The sanction is read before the run is stored, so a failed read cannot leave a run
   with no eligibility findings. A missing table counts as no sanction.
6. **Not changed.** No stage moves, no pack or engine version, no formula. The 2% minimum net
   borrowing rate that AD-ELG005 applies is still not in either guideline document (register
   section 1). The debt share is still measured on the loan amount, not on the amount disbursed
   ("whichever is lesser", IG 8.3). Both stay open in the register.
## Consequences
- A DPR can be written and closed before any lender has acted, which is the order the scheme sets.
- A sanction that breaks a limit the proposal met is now flagged, with the letter on file. A
  sanction smaller than the proposal is not flagged: the rules test limits, not agreement.
- The pack version stays 1.0.0 (see ADR 0027, point 3). A calculation result does not change. The
  eligibility findings can: an engagement with a recorded sanction can now show findings it would
  not have shown before. The finding inputs are not part of a run's input hash, which was already
  true of the loan columns.
- The wizard's rate field and the engagement page say "proposed" and "assumed". A figure entered
  earlier from a sanction letter is shown as proposed. The firm can record the sanction to place
  it where it belongs. Nothing is converted automatically, because the engagement cannot tell
  which meaning an old value had.
- The DPR report is labelled as the proposal. It has no sanction section. The sanction follows the
  approval of the DPR, so it is not part of the DPR.
- The proposed rate still drives the indicative subvention in the DPR report. Neither document
  defines how the subvention is computed beyond the percentage and three years, so the report's
  figure stays indicative.
