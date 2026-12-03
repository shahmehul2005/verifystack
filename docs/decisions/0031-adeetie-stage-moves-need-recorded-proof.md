# 0031. A forward stage move needs the outcome record that proves it
- Status: Accepted
- Date: 2026-12-01
## Context
ADR 0027 made the ADEETIE stage list follow the Implementation Guidelines and left the tracker
advisory: any forward step, one at a time, was allowed. ADR 0028 added outcome records for the
decisions other parties make, each with a reference number or the letter. Five stages record
exactly such a decision. With the tracker advisory, an engagement could show "Implementation"
with no loan sanction on file, or "M&V accepted" with no acceptance.
## Decision
1. **A forward move into five stages needs the proving record.**

   | Stage | Needs | Source |
   |---|---|---|
   | DPR approved | committee decision: approved | IG 15(d) |
   | Implementation | loan sanction: sanctioned | IG 15(e) |
   | M&V | completion notice: notified | IG 15(f) |
   | M&V accepted | M&V decision: accepted | IG 15(g)-(h) |
   | Interest subvention | subvention record: directed, claim lodged, claim approved or released | IG 15(h), 16 |

   The firm's own stages (EoI, IGEA, DPR draft, review, final) and Loan and Closed need nothing.
   Loan is the stage where the MSME applies for the loan, so the sanction is what it leads to,
   not what it needs. It is reached from DPR approved, which already needs the committee's
   approval.
2. **The proof is the latest standing record of that type.** Records a later correction replaces
   are ignored. Of the rest, the latest by the date on the letter, then by the time it was
   entered. A later refusal therefore outranks an earlier grant. A lone "claim rejected" does not
   prove the subvention has started.
3. **Only forward moves are checked.** A move back still needs a reason and no proof. An
   engagement already in or past a stage is not moved or re-checked.
4. **No override.** There is no way to move forward without the record. The record needs only a
   reference number or the attached letter, so the cost of a legitimate move is a minute.
5. **Enforced in the route, shown on the page.** The stage route refuses with a plain message
   that names the missing record. The tracker disables the forward button and prints the same
   reason. A missing outcome table (migration 0031 not applied) blocks these five moves with a
   message saying so. It does not let them through, because a check that silently stops
   applying is worse than a stage that waits.
6. **Still advisory for everything else.** A stage move changes no status or phase and unlocks or
   locks no calculation or sign-off. A record still moves no stage by itself.
## Consequences
- An engagement at Loan, MV or another stage with no matching record cannot move on until the
  firm records the step. Existing engagements in that position are not changed, but their next
  forward move now needs the record. This takes effect on deploy.
- The record is the firm's entry from a letter. The check is that a record exists, not that it
  is true. The attached letter and the correction history remain the control.
- The mapping from stage to record is the author's reading of section 15. A reviewer should
  confirm it, in particular that M&V is entered on a completion notice and that any subvention
  step other than a rejection counts as having started.
- The stage list, ids and order are unchanged (ADR 0027).
