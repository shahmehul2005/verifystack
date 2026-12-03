-- The interest subvention an ADEETIE application claims (ADR 0034).
--
-- Rule AD-ELG005 checks the claimed subvention against the enterprise category's entitlement
-- (5% for Micro and Small, 3% for Medium: Operational Guidelines, Benefits; Implementation
-- Guidelines 5 and 7.1). The rule existed, but nothing held the claimed figure, so the check
-- never ran. This column holds it, as the firm reads it from the application.
--
-- Optional. Null means no claim is recorded, and the check does not run. Nothing is computed
-- from it.
--
-- REQUIRES: 0002 (ADEETIE engagement fields)

alter table public.engagements
  add column if not exists claimed_subvention_pct numeric(5, 2)
    check (claimed_subvention_pct is null or (claimed_subvention_pct >= 0 and claimed_subvention_pct <= 100));

comment on column public.engagements.claimed_subvention_pct is
  'ADEETIE: interest subvention percentage the application claims. Read by rule AD-ELG005. Null when not recorded.';
