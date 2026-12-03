# 0034. The claimed subvention is recorded, so AD-ELG005 can check it
- Status: Accepted
- Date: 2026-12-01
## Context
AD-ELG005 blocks a claimed subvention above the enterprise category's entitlement (5% Micro and
Small, 3% Medium: OG Benefits; IG 5, 7.1). The rule existed with tests, but nothing in the app
held the claimed figure, so the check never ran (ADR 0032).
## Decision
1. **One nullable column**, `engagements.claimed_subvention_pct` (migration 0033), from 0 to 100.
   Null means no claim is recorded, and the check does not run.
2. **Entered on the Proposed loan card** by the lead verifier (`adeetie.operate`), from the
   application. It is optional.
3. **Read at calculation.** The run route passes it to the rules. A claim above the entitlement
   gives the existing AD-ELG005 block finding.
4. **Works before the migration.** The form sends the claim only when there is one now or was
   one before, so saving the loan fields does not fail on a database without the column. Sending
   a claim to such a database returns a plain message naming the migration.
5. **Nothing is computed from it.** No subvention amount, interest or repayment.
## Consequences
- The `wrong_subvention_claim` variant of the synthetic data set is testable by entering 5% on a
  Medium enterprise.
- The figure is typed from the application. It is not extracted, and nothing ties it to a
  document.
