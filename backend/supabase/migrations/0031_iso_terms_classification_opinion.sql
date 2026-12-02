-- ISO 14064-3:2019 alignment, first set (docs/product/iso-14064-3-gap-analysis.md, items 1-4).
--   1. engagement_terms: level of assurance, objectives, criteria, scope, materiality (clause 5.1).
--   2. findings: one classification across rule, desk and manual findings (5.4.1, 6.3.1).
--   3. opinions: the verification opinion, bound to the assessment it was formed on (6.3.2, 9).
--   4. signoffs: which opinion a signature attests.
-- The reported GHG statement uses the existing declared_values table at statement.* paths.
-- Additive only: no existing row changes meaning. Null classification columns mean "use the default
-- for the rule id" (backend/domain/findings/classify.ts).

-- 1. Engagement terms ------------------------------------------------------------------------------
create table if not exists public.engagement_terms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  version int not null check (version > 0),
  content jsonb not null,
  content_hash text not null,
  outcome text not null check (outcome in ('complete', 'blocked')),
  recorded_by uuid not null references auth.users(id),
  recorded_name text not null,
  created_at timestamptz not null default now(),
  unique (engagement_id, version)
);
create index if not exists engagement_terms_eng_idx on public.engagement_terms (engagement_id, version desc);
alter table public.engagement_terms enable row level security;
drop policy if exists engagement_terms_member_read on public.engagement_terms;
create policy engagement_terms_member_read on public.engagement_terms
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.engagement_terms from authenticated, anon;
drop trigger if exists engagement_terms_append_only on public.engagement_terms;
create trigger engagement_terms_append_only
  before update or delete on public.engagement_terms
  for each row execute function public.forbid_mutation();
comment on table public.engagement_terms is
  'Versioned, immutable engagement terms (ISO 14064-3 5.1): type, level of assurance, objectives, criteria, scope, materiality, responsible party, intended users. A CCTS sign-off gate.';

-- 2. Finding classification ------------------------------------------------------------------------
alter table public.findings
  add column if not exists finding_kind text,
  add column if not exists request_type text,
  add column if not exists emission_category text,
  add column if not exists magnitude_tco2e numeric,
  add column if not exists corrected boolean not null default false,
  add column if not exists classified_by uuid references auth.users(id),
  add column if not exists classified_at timestamptz;
alter table public.findings drop constraint if exists findings_finding_kind_check;
alter table public.findings add constraint findings_finding_kind_check
  check (finding_kind is null or finding_kind in ('misstatement', 'non_conformity', 'scope_limitation', 'observation'));
alter table public.findings drop constraint if exists findings_request_type_check;
alter table public.findings add constraint findings_request_type_check
  check (request_type is null or request_type in ('CL', 'CAR', 'FAR'));
alter table public.findings drop constraint if exists findings_emission_category_check;
alter table public.findings add constraint findings_emission_category_check
  check (emission_category is null or emission_category in ('direct', 'indirect', 'output', 'none'));
comment on column public.findings.magnitude_tco2e is
  'Signed tCO2e set by the verifier: reported minus best estimate. Positive overstates the statement. Null: use the unsigned magnitude.';

-- 3. Opinions --------------------------------------------------------------------------------------
create table if not exists public.opinions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  version int not null check (version > 0),
  opinion_type text not null check (opinion_type in ('unmodified', 'modified', 'adverse', 'disclaimer')),
  reasons text not null default '',
  conclusion text not null check (char_length(conclusion) >= 30),
  assessment jsonb not null,
  assessment_hash text not null,
  content_hash text not null,
  recorded_by uuid not null references auth.users(id),
  recorded_name text not null,
  created_at timestamptz not null default now(),
  unique (engagement_id, version)
);
create index if not exists opinions_eng_idx on public.opinions (engagement_id, version desc);
alter table public.opinions enable row level security;
drop policy if exists opinions_member_read on public.opinions;
create policy opinions_member_read on public.opinions
  for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.opinions from authenticated, anon;
drop trigger if exists opinions_append_only on public.opinions;
create trigger opinions_append_only
  before update or delete on public.opinions
  for each row execute function public.forbid_mutation();
comment on table public.opinions is
  'Versioned, immutable verification opinion (ISO 14064-3 6.3.2, 9) with the materiality assessment and its hash. Stale when the assessment changes.';

-- 4. Signoffs attest an opinion --------------------------------------------------------------------
alter table public.signoffs
  add column if not exists opinion_id uuid references public.opinions(id),
  add column if not exists opinion_hash text;
