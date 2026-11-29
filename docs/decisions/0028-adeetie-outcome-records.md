# 0028. ADEETIE outcomes are recorded as append-only rows that cite their letter
- Status: Accepted
- Date: 2026-11-29
## Context
The ADEETIE journey runs through steps that other parties decide: the committee approves the DPR, a
lender sanctions the loan, the MSME gives notice that the project is complete, BEE's committee
accepts the M&V report, and the lender claims the interest subvention (Implementation Guidelines
section 15; regulatory register). VerifyStack does not make those decisions. Until now it held no
record of them. The stage tracker (ADR 0027) is only a label, and the loan figures sit on the
engagement as three editable columns.
A later change will let a stage move only where a recorded document proves the step. That needs a
record of each outcome that cannot be quietly changed, and that points at the letter which proves
it.
The older append-only tables (ADR 0012) use a row trigger that refuses UPDATE and DELETE. A test
against a real Postgres (PGlite) showed that the same pattern leaves `TRUNCATE` open: a row trigger
does not fire on it.
## Decision
One table, `adeetie_outcome_records` (migration `0031`).
1. **Five record types:** `committee_decision`, `loan_sanction`, `completion_notice`,
   `mv_acceptance`, `subvention_claim`. Each type allows a fixed set of outcomes. Typed columns hold
   what a later check will read: amount, rate, period label, date, issuer, reference number.
   Constraints refuse an outcome that does not belong to the type, a field that the type does not
   use, a sanction without its terms, and a claim without its period.
2. **Append-only, with correction.** A row is never edited or deleted. A correction is a new row
   whose `supersedes_id` names the row it replaces, and it must give a reason. A unique index
   allows one correction per row, so history stays a line, not a tree. The current record is the
   latest row that nothing supersedes. Row triggers refuse UPDATE and DELETE, and a statement
   trigger refuses TRUNCATE.
3. **A record needs evidence.** It must carry a reference number, an attached letter, or both. A
   record with neither would prove nothing.
4. **The letter is a document of this engagement.** `document_id` is a foreign key to `documents`
   with the default NO ACTION. `ON DELETE SET NULL` would erase the evidence the record rests on.
   `CASCADE` would delete the record. The document removal route counts citing records and answers
   409 with a plain message. A corrected record still cites its letter, so a cited letter can never
   be removed. That is intended: the history must stay provable.
5. **A tenant guard trigger.** The service role bypasses RLS, so a bug in a route could pair a
   record with another firm's engagement or document. A trigger checks that the engagement is
   ADEETIE, that the organisation matches, and that the document and the superseded record belong
   to the same engagement. The repo had no such guard before; this is the first.
6. **Capabilities are reused.** `adeetie.operate` (lead verifier) records, `adeetie.view` reads.
   No capability is added or widened. `engagements.stage` is not used: moving a label and
   recording an outcome are different acts.
7. **Advisory only.** A record moves no stage, unlocks nothing and changes no result. It stores
   what a third party decided, as the firm reads it from the letter. The firm enters it. External
   parties have no accounts.
8. **The page tolerates a missing table.** The migration is applied separately. Until then the
   panel shows a notice, and document removal still works because the count treats a missing
   table as zero.
9. **No money flows.** Amounts are recorded as stated in the letter. Nothing here computes a
   subvention, a repayment or a loan share, and no M&V formula is added.
## Consequences
- A reviewer can see what was decided, when, by whom, under which reference, and on which letter.
  A mistake is visible as a correction, not as an overwritten value.
- The engagement's loan columns are not changed. The loan sanction record is the place for the
  sanctioned figures; moving the DPR onto a proposed loan is a later change.
- A cited letter cannot be deleted by anyone through the app. The table uses `forbid_mutation`,
  which steps aside when `verifystack.allow_purge` is on for the transaction. So operational purge
  works as it does for `facts`: without that setting, deleting an engagement that has outcome
  records is refused, because the cascade is a DELETE on an append-only table.
- The firm types the outcome in. Nothing checks it against the letter, so a wrong entry is possible.
  The attached letter and the correction history are the control.
- **Gap on the older tables.** `audit_events`, `calculation_runs`, `signoffs`, `facts` and
  `factor_verifications` use `forbid_mutation` as a row trigger only (migration 0012). A row trigger
  does not fire on `TRUNCATE`, and the service role holds that privilege, so those tables can still
  be emptied. The PGlite test showed it. This change does not touch them. A later migration should
  add the statement trigger to each.
- The outcome vocabulary for the subvention (who issues each outcome, and what "claim returned"
  means) is the author's reading of Implementation Guidelines 15 to 19. It needs a domain reviewer.
- Nothing is applied. The user applies migration `0031`.
