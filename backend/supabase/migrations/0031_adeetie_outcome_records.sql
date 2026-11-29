-- ADEETIE outcome records: what other parties decided or did, entered by the firm.
--
-- An ADEETIE project passes through hands that are not the firm's: the Technical
-- Committee approves the DPR, a lender sanctions the loan, the MSME reports that the
-- project is complete, BEE or the PMU accepts the M&V report, the lender claims the
-- interest subvention (Implementation Guidelines, March 2026, section 15). Those
-- parties have no VerifyStack accounts. The firm records each outcome here, with the
-- reference printed on the letter or the letter itself attached (ADR 0028).
--
-- Rows are immutable and written only by the server. A wrong entry is corrected by a
-- new row whose supersedes_id points at it. Nothing here feeds a calculation, a rule
-- or a stage: the stage tracker stays advisory (ADR 0027).
--
-- The repository has no database-level guarantee that a child row's organization_id
-- matches its engagement's (routes enforce it). This table adds one, because a record
-- of a committee's decision attached to the wrong firm's engagement would be worse than
-- most. The trigger also keeps the table to ADEETIE engagements and keeps an attached
-- letter and a corrected record inside the same engagement.

create table if not exists public.adeetie_outcome_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  record_type text not null
    check (record_type in (
      'committee_decision', 'loan_sanction', 'completion_notice', 'mv_acceptance', 'subvention_claim'
    )),
  outcome text not null,
  /** The date the decision or event happened, as printed on the document. Not the date entered. */
  occurred_on date not null,
  /** Who decided or did it: the committee, the lender, BEE, the MSME. Free text as printed. */
  issuer text not null check (char_length(btrim(issuer)) between 2 and 200),
  /** The reference printed on the letter or portal record. */
  reference_no text check (reference_no is null or char_length(btrim(reference_no)) between 1 and 100),
  /**
   * The letter, already uploaded to this engagement. No cascade: a document a record rests
   * on cannot be deleted, and the removal route says so before it gets that far.
   */
  document_id uuid references public.documents(id),
  /** Loan sanction: the sanctioned amount. Subvention claim: the amount claimed or released. */
  amount_inr numeric(16, 2) check (amount_inr is null or amount_inr > 0),
  /** Loan sanction only: the sanctioned interest rate, percent per annum. */
  rate_pct numeric(6, 3) check (rate_pct is null or (rate_pct > 0 and rate_pct <= 100)),
  /** Subvention claim only: the period the claim covers, as written ("Q3 FY2027-28"). */
  period_label text check (period_label is null or char_length(btrim(period_label)) between 1 and 40),
  note text check (note is null or char_length(note) <= 1000),
  /** The earlier record this one corrects. */
  supersedes_id uuid references public.adeetie_outcome_records(id),
  recorded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),

  constraint adeetie_outcome_records_outcome_for_type check (
    (record_type = 'committee_decision' and outcome in ('approved', 'changes_requested', 'rejected'))
    or (record_type = 'loan_sanction' and outcome in ('sanctioned', 'declined'))
    or (record_type = 'completion_notice' and outcome = 'notified')
    or (record_type = 'mv_acceptance' and outcome in ('accepted', 'returned', 'rejected'))
    or (record_type = 'subvention_claim' and outcome in (
      'commencement_directed', 'claim_lodged', 'claim_approved', 'claim_rejected', 'released'
    ))
  ),
  -- No record without evidence: a reference number, a letter, or both.
  constraint adeetie_outcome_records_has_evidence check (reference_no is not null or document_id is not null),
  constraint adeetie_outcome_records_fields_for_type check (
    (amount_inr is null or record_type in ('loan_sanction', 'subvention_claim'))
    and (rate_pct is null or record_type = 'loan_sanction')
    and (period_label is null or record_type = 'subvention_claim')
  ),
  -- A sanction states its amount and rate.
  constraint adeetie_outcome_records_sanction_terms check (
    record_type <> 'loan_sanction' or outcome <> 'sanctioned' or (amount_inr is not null and rate_pct is not null)
  ),
  -- A claim names its period. The direction to begin the subvention does not have one.
  constraint adeetie_outcome_records_claim_period check (
    record_type <> 'subvention_claim' or outcome = 'commencement_directed' or period_label is not null
  ),
  -- A correction says why.
  constraint adeetie_outcome_records_correction_reason check (
    supersedes_id is null or (note is not null and char_length(btrim(note)) >= 5)
  ),
  constraint adeetie_outcome_records_not_self check (supersedes_id is null or supersedes_id <> id)
);

create index if not exists adeetie_outcome_records_eng_idx
  on public.adeetie_outcome_records (engagement_id, occurred_on desc, created_at desc);

-- A record is corrected once. A second correction points at the first correction.
create unique index if not exists adeetie_outcome_records_supersedes_uidx
  on public.adeetie_outcome_records (supersedes_id)
  where supersedes_id is not null;

-- Lets the document-removal route find the records that cite a letter.
create index if not exists adeetie_outcome_records_document_idx
  on public.adeetie_outcome_records (document_id)
  where document_id is not null;

-- ---------------------------------------------------------------------------
-- Consistency guard
-- ---------------------------------------------------------------------------

create or replace function public.adeetie_outcome_records_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  eng record;
  doc record;
  prior record;
begin
  select organization_id, scheme into eng from public.engagements where id = new.engagement_id;
  if not found or eng.organization_id is distinct from new.organization_id then
    raise exception 'adeetie_outcome_records: engagement % does not belong to organization %',
      new.engagement_id, new.organization_id
      using errcode = 'check_violation';
  end if;
  if eng.scheme is distinct from 'ADEETIE' then
    raise exception 'adeetie_outcome_records: engagement % is not an ADEETIE engagement', new.engagement_id
      using errcode = 'check_violation';
  end if;

  if new.document_id is not null then
    select organization_id, engagement_id into doc from public.documents where id = new.document_id;
    if not found
       or doc.organization_id is distinct from new.organization_id
       or doc.engagement_id is distinct from new.engagement_id then
      raise exception 'adeetie_outcome_records: document % is not in engagement %', new.document_id, new.engagement_id
        using errcode = 'check_violation';
    end if;
  end if;

  if new.supersedes_id is not null then
    select organization_id, engagement_id, record_type into prior
      from public.adeetie_outcome_records where id = new.supersedes_id;
    if not found
       or prior.organization_id is distinct from new.organization_id
       or prior.engagement_id is distinct from new.engagement_id
       or prior.record_type is distinct from new.record_type then
      raise exception 'adeetie_outcome_records: record % cannot correct record %', new.id, new.supersedes_id
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists adeetie_outcome_records_guard on public.adeetie_outcome_records;
create trigger adeetie_outcome_records_guard
  before insert on public.adeetie_outcome_records
  for each row execute function public.adeetie_outcome_records_guard();

-- ---------------------------------------------------------------------------
-- Tenant isolation, server-only writes, append-only (ADR 0008, migration 0012)
-- ---------------------------------------------------------------------------

alter table public.adeetie_outcome_records enable row level security;

drop policy if exists adeetie_outcome_records_member_read on public.adeetie_outcome_records;
create policy adeetie_outcome_records_member_read on public.adeetie_outcome_records
  for select to authenticated using (public.is_org_member(organization_id));

revoke insert, update, delete, truncate on public.adeetie_outcome_records from authenticated, anon;

drop trigger if exists adeetie_outcome_records_append_only on public.adeetie_outcome_records;
create trigger adeetie_outcome_records_append_only
  before update or delete on public.adeetie_outcome_records
  for each row execute function public.forbid_mutation();

-- A row trigger does not fire on TRUNCATE, and the service role holds the privilege. The
-- older append-only tables share that gap. This statement trigger closes it here.
drop trigger if exists adeetie_outcome_records_no_truncate on public.adeetie_outcome_records;
create trigger adeetie_outcome_records_no_truncate
  before truncate on public.adeetie_outcome_records
  for each statement execute function public.forbid_mutation();

comment on table public.adeetie_outcome_records is
  'ADEETIE outcomes decided or done by other parties (committee, lender, BEE, MSME), entered by the firm with the letter or its reference. Immutable; a correction is a new row whose supersedes_id names the one it replaces. Server-only writes. Feeds no calculation or stage.';
