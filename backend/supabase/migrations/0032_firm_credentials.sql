-- Firm credentials: the accreditation or empanelment a firm holds (ADR 0033).
--
-- An ADEETIE energy audit and its M&V are done by an empanelled energy auditing agency
-- (Implementation Guidelines, March 2026, section 15(b) and (g)). A CCTS verification is done
-- by an accredited carbon verification agency. The product held neither credential. A firm
-- admin now records them here, with the reference and the validity dates printed on the letter.
--
-- Nothing reads these rows to allow or refuse work. Opening an ADEETIE engagement without a
-- current empanelment shows a warning and is recorded in the audit event. It is not blocked.
-- This is the firm's own statement. It is not checked against BEE's published list.
--
-- Rows are written only by the server. A wrong entry is removed and entered again. Each
-- change is an audit event, and the engagement-created event copies the credential it saw.
--
-- REQUIRES: 0001 (organizations), 0012 (server-only writes pattern)

create table if not exists public.firm_credentials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('bee_empanelment', 'acva_accreditation')),
  /** The empanelment or accreditation number as printed. */
  reference_no text not null check (char_length(btrim(reference_no)) between 2 and 100),
  /** Who granted it, as printed (for example the Bureau of Energy Efficiency). */
  issuer text not null check (char_length(btrim(issuer)) between 2 and 200),
  /** Sectors, clusters or categories the credential covers, as written. */
  scope_note text check (scope_note is null or char_length(scope_note) <= 500),
  valid_from date not null,
  /** Null when the letter states no end date. */
  valid_until date,
  recorded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint firm_credentials_dates check (valid_until is null or valid_until >= valid_from)
);

create index if not exists firm_credentials_org_idx
  on public.firm_credentials (organization_id, kind, valid_from desc);

alter table public.firm_credentials enable row level security;

drop policy if exists firm_credentials_member_read on public.firm_credentials;
create policy firm_credentials_member_read on public.firm_credentials
  for select to authenticated using (public.is_org_member(organization_id));

revoke insert, update, delete, truncate on public.firm_credentials from authenticated, anon;

comment on table public.firm_credentials is
  'Accreditation or empanelment a firm holds, as the firm records it from the letter. Server-only writes. Shown as a warning at ADEETIE engagement creation; never blocks work.';
