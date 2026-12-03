# 0033. A firm records its credentials, and an ADEETIE engagement warns without one
- Status: Accepted
- Date: 2026-12-01
## Context
ADEETIE audits and M&V are done by an empanelled energy auditing agency (Implementation
Guidelines 15(b), 15(g)). CCTS verification is done by an accredited carbon verification agency.
The product held neither credential. `organizations.kind` says only whether a firm is an ACVA or
an energy auditor firm, and the Team page printed "BEE ACVA Accredited" from that kind alone.
## Decision
1. **A table of firm credentials** (migration 0032): kind (`bee_empanelment` or
   `acva_accreditation`), reference number, issuer, optional scope, valid from, and optional valid
   until. The firm records it from its letter. Members read it; only the server writes.
2. **The firm admin records it**, on the Team page, under `team.manage`. That is the capability
   that already manages the firm. No capability is added or widened. A wrong entry is removed and
   entered again. Each change is an audit event that keeps the values, so the history survives the
   row.
3. **Warn, never block.** When a lead verifier opens the new-engagement wizard and picks ADEETIE,
   the wizard warns if the firm records no BEE empanelment valid today, or only an expired one.
   The engagement can still be created.
4. **Recorded at creation.** The `engagement.created` audit event for an ADEETIE engagement
   carries `firm_empanelment`: current, expired, none, or unavailable (table missing or read
   failed), with the reference and end date when there is one. A failed read never stops the
   creation.
5. **Not checked against BEE.** The record is the firm's statement. Nothing compares it with
   BEE's published list of empanelled agencies, and the UI says so.
6. **CCTS is unchanged.** ACVA accreditation can be recorded, but no CCTS screen reads it yet.
## Consequences
- An engagement opened without an empanelment on record carries that fact in its audit trail.
- Opening an engagement works before migration 0032 is applied. The wizard shows no warning, the
  audit event says "unavailable", and the Team page shows a notice in place of the list.
- A firm can record a false credential. The warning is a prompt, not a control.
- The Team page's "BEE ACVA Accredited" badge still comes from `organizations.kind`. It should
  read from the recorded credential instead. That copy change is left for the owner of that page.
