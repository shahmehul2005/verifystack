-- CCTS first, ISO 14064-3 where CCTS is silent (ADR 0029; docs/product/iso-14064-3-workflow-alignment.md, items 1-7).
--   1. engagement_teams: the verification team and independent reviewer, with credentials
--      (ACVA accreditation procedure 4.3, 5.4; CCTS Detailed Procedure 6(7), 6(15)).
--   2. reported_statements: the entity's GHG statement, versioned from the initial submission, each
--      version pointing at the entity's document (CCTS 6(5), 6(14)(ii); ISO 14064-3:2006 A.2.3.2).
--   3. control_tests: tests of the entity's data controls (CCTS 5(20), 6(8)(vii), 6(10)(i); ISO 4.5).
--   4. sample_tests: tests of individual records drawn by the sampling plan (CCTS 6(8)(v); ISO 4.4.3).
--   5. engagement_communications: meetings, interviews, notices to the entity (CCTS 6(7), 6(16)(iii); ISO A.2.10.4).
-- Additive only. Every table is append-only; the latest row for a key is the current one.

-- 1. Engagement team -------------------------------------------------------------------------------
create table if not exists public.engagement_teams (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  version int not null check (version > 0),
  content jsonb not null,
  content_hash text not null,
  outcome text not null check (outcome in ('complete', 'incomplete')),
  recorded_by uuid not null references auth.users(id),
  recorded_name text not null,
  created_at timestamptz not null default now(),
  unique (engagement_id, version)
);
create index if not exists engagement_teams_eng_idx on public.engagement_teams (engagement_id, version desc);
alter table public.engagement_teams enable row level security;
drop policy if exists engagement_teams_member_read on public.engagement_teams;
create policy engagement_teams_member_read on public.engagement_teams
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.engagement_teams from authenticated, anon;
drop trigger if exists engagement_teams_append_only on public.engagement_teams;
create trigger engagement_teams_append_only
  before update or delete on public.engagement_teams
  for each row execute function public.forbid_mutation();
comment on table public.engagement_teams is
  'Versioned, immutable verification team per engagement: leader, members, sector expert, independent reviewer, external experts, credentials. CCTS: team of at least four, reviewer off the team.';

-- 2. Reported statement ----------------------------------------------------------------------------
create table if not exists public.reported_statements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  version int not null check (version > 0),
  values jsonb not null,
  source_document_id uuid references public.documents(id),
  source_page int check (source_page is null or source_page > 0),
  source_reference text not null default '',
  reason text not null default '',
  finding_ids uuid[] not null default '{}',
  content_hash text not null,
  recorded_by uuid not null references auth.users(id),
  recorded_name text not null,
  created_at timestamptz not null default now(),
  unique (engagement_id, version),
  check (version = 1 or char_length(reason) >= 20)
);
create index if not exists reported_statements_eng_idx on public.reported_statements (engagement_id, version desc);
alter table public.reported_statements enable row level security;
drop policy if exists reported_statements_member_read on public.reported_statements;
create policy reported_statements_member_read on public.reported_statements
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.reported_statements from authenticated, anon;
drop trigger if exists reported_statements_append_only on public.reported_statements;
create trigger reported_statements_append_only
  before update or delete on public.reported_statements
  for each row execute function public.forbid_mutation();
comment on table public.reported_statements is
  'The responsible party''s GHG statement as reported, version 1 = initial submission. A later version needs a reason and may name the findings that caused it (CCTS 6(14)(ii)). values: tCO2e for emissions, t for output.';

-- 3. Control tests ---------------------------------------------------------------------------------
create table if not exists public.control_tests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  control_key text not null,
  description text not null,
  method text not null check (method in ('inquiry', 'walkthrough', 'inspection', 'reperformance')),
  result text not null check (result in ('effective', 'deviation', 'not_applicable')),
  note text not null default '',
  document_ids uuid[] not null default '{}',
  tested_by uuid not null references auth.users(id),
  tested_name text not null,
  created_at timestamptz not null default now(),
  check (result <> 'deviation' or char_length(note) >= 10)
);
create index if not exists control_tests_eng_idx on public.control_tests (engagement_id, control_key, created_at desc);
alter table public.control_tests enable row level security;
drop policy if exists control_tests_member_read on public.control_tests;
create policy control_tests_member_read on public.control_tests
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.control_tests from authenticated, anon;
drop trigger if exists control_tests_append_only on public.control_tests;
create trigger control_tests_append_only
  before update or delete on public.control_tests
  for each row execute function public.forbid_mutation();
comment on table public.control_tests is
  'Tests of the entity''s data controls. The latest row per control_key is current; earlier rows are the history.';

-- 4. Sample tests ----------------------------------------------------------------------------------
create table if not exists public.sample_tests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  stream_id text not null,
  item_ref text not null check (char_length(item_ref) between 1 and 200),
  test_type text not null check (test_type in ('vouching', 'retracing', 'recomputation', 'confirmation', 'observation', 'inquiry')),
  reported_value numeric,
  verified_value numeric,
  unit text not null default '',
  result text not null check (result in ('agrees', 'differs', 'not_found')),
  document_id uuid references public.documents(id),
  page int check (page is null or page > 0),
  note text not null default '',
  tested_by uuid not null references auth.users(id),
  tested_name text not null,
  created_at timestamptz not null default now(),
  check (result <> 'differs' or (reported_value is not null and verified_value is not null))
);
create index if not exists sample_tests_eng_idx on public.sample_tests (engagement_id, stream_id, item_ref, created_at desc);
alter table public.sample_tests enable row level security;
drop policy if exists sample_tests_member_read on public.sample_tests;
create policy sample_tests_member_read on public.sample_tests
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.sample_tests from authenticated, anon;
drop trigger if exists sample_tests_append_only on public.sample_tests;
create trigger sample_tests_append_only
  before update or delete on public.sample_tests
  for each row execute function public.forbid_mutation();
comment on table public.sample_tests is
  'One tested record from the sampling plan. The latest row per (stream_id, item_ref) is current. Differences are projected to the stream in code.';

-- 5. Communications --------------------------------------------------------------------------------
create table if not exists public.engagement_communications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  kind text not null check (kind in (
    'team_notified', 'plan_issued', 'opening_meeting', 'interview', 'closing_meeting',
    'call', 'email', 'draft_report_issued', 'factual_comments', 'other'
  )),
  occurred_on date not null,
  attendees text not null default '',
  summary text not null check (char_length(summary) >= 10),
  reference_version int,
  finding_ids uuid[] not null default '{}',
  document_ids uuid[] not null default '{}',
  recorded_by uuid not null references auth.users(id),
  recorded_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists engagement_communications_eng_idx on public.engagement_communications (engagement_id, occurred_on desc);
alter table public.engagement_communications enable row level security;
drop policy if exists engagement_communications_member_read on public.engagement_communications;
create policy engagement_communications_member_read on public.engagement_communications
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.engagement_communications from authenticated, anon;
drop trigger if exists engagement_communications_append_only on public.engagement_communications;
create trigger engagement_communications_append_only
  before update or delete on public.engagement_communications
  for each row execute function public.forbid_mutation();
comment on table public.engagement_communications is
  'Record of interactions with the entity (CCTS 6(16)(iii)): team notice, plan issue, meetings, interviews, calls, draft report and factual comments.';
