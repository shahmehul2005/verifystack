# 0035. Subvention tracking reads the outcome records and computes nothing
- Status: Accepted
- Date: 2026-12-01
## Context
After M&V the subvention runs for up to three years, reimbursed quarterly (OG Benefits (a);
IG 5; IG 8.4). The steps are recorded as `subvention_claim` outcome records (ADR 0028): the
direction to begin, then for each period a claim lodged, approved, rejected or released. A list of
records does not show where each period stands. The scheme's money flow is out of scope: no
subvention, interest or repayment is to be computed.
## Decision
1. **A read-only panel** on the ADEETIE engagement page, under the outcome records, built by
   `domain/adeetie/subvention.ts` from the same records.
2. **Per period, the latest standing status.** Claims are grouped by their period label,
   ignoring case and spacing. A correction replaces the record it names. The latest record by
   date decides the status.
3. **Amounts as recorded.** Each period shows the amount on its latest record. The one total,
   "released, as recorded", adds the amounts of periods whose latest status is released, and
   counts released periods that carry no amount instead of treating them as zero.
4. **A count, not a date.** The guidelines limit the subvention to three years, reimbursed
   quarterly, so at most twelve periods. The panel shows periods recorded against twelve and
   warns above it. The guidelines do not say here when the three years start, so no end date is
   computed.
5. **Context.** The panel shows the latest M&V decision, because the subvention depends on the
   saving being sustained (OG Eligibility (v)).
6. **Shown only when the outcome table exists.** Before migration 0031 the outcome records panel
   carries the notice.
## Consequences
- A reviewer sees each period's position without reading every record.
- Two labels for one period ("Q1 FY2027-28" and "Apr-Jun 2027") count as two. The over-limit
  warning is the only signal of that.
- Nothing here checks a claim against the loan, the rate or the savings.
