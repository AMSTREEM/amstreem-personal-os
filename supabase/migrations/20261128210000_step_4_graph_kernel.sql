-- Step 4: additive graph kernel. Existing workspace snapshots remain authoritative during strangler cutover.
-- Hardened against service-role/Edge Function writes promoting claims to confirmed.
create table if not exists public.entities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('ambition','goal','project','task','habit','event','note','decision','memory')),
  title text not null check (char_length(title) between 1 and 500),
  body jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object'),
  source_table text,
  source_id text,
  migration_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  deleted_at timestamptz,
  version bigint not null default 1 check (version > 0),
  unique (user_id, id),
  unique (user_id, source_table, source_id)
);
create index if not exists entities_user_kind_created_idx on public.entities(user_id, kind, created_at desc);

create table if not exists public.edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  src uuid not null,
  dst uuid not null,
  type text not null check (type in ('serves','blocks','relates','conflicts','derived_from')),
  weight real not null default 1 check (weight between 0 and 1),
  source_key text,
  migration_batch_id uuid,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  check (src <> dst),
  foreign key (user_id, src) references public.entities(user_id,id) on delete cascade,
  foreign key (user_id, dst) references public.entities(user_id,id) on delete cascade,
  unique (user_id, source_key)
);
create index if not exists edges_user_src_idx on public.edges(user_id, src);
create index if not exists edges_user_dst_idx on public.edges(user_id, dst);
create index if not exists edges_user_type_idx on public.edges(user_id, type);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_id uuid,
  text text not null check (char_length(text) between 1 and 4000),
  state text not null check (state in ('confirmed','known','observed','suspected','recommended')),
  source jsonb not null default '{}'::jsonb check (jsonb_typeof(source) = 'object'),
  confidence real check (confidence is null or confidence between 0 and 1),
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  recorded_at timestamptz not null default now(),
  review_after timestamptz,
  superseded_by uuid,
  deleted_at timestamptz,
  source_table text,
  source_id text,
  migration_batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1 check (version > 0),
  check (valid_to is null or valid_to > valid_from),
  unique (user_id,id),
  unique (user_id,source_table,source_id),
  foreign key (user_id,entity_id) references public.entities(user_id,id) on delete set null (entity_id),
  foreign key (user_id,superseded_by) references public.claims(user_id,id) deferrable initially deferred
);
create index if not exists claims_user_entity_valid_idx on public.claims(user_id, entity_id, valid_from desc);
create index if not exists claims_user_asof_idx on public.claims(user_id, valid_from, valid_to);
create index if not exists claims_user_review_idx on public.claims(user_id, review_after) where review_after is not null;
create index if not exists claims_user_superseded_idx on public.claims(user_id, superseded_by) where superseded_by is not null;

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 80),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  diff jsonb not null default '{}'::jsonb check (jsonb_typeof(diff) = 'object'),
  reason_claim_id uuid,
  risk text not null default 'medium' check (risk in ('low','medium','high')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','undone','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  version bigint not null default 1 check (version > 0),
  migration_batch_id uuid,
  unique (user_id,id),
  foreign key (user_id,reason_claim_id) references public.claims(user_id,id) on delete set null (reason_claim_id)
);
create index if not exists proposals_user_status_created_idx on public.proposals(user_id,status,created_at desc);
create index if not exists proposals_user_reason_claim_idx on public.proposals(user_id,reason_claim_id) where reason_claim_id is not null;

create table if not exists public.ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  proposal_id uuid,
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result) = 'object'),
  undo_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(undo_payload) = 'object'),
  actor text not null check (actor in ('user','system','import')),
  created_at timestamptz not null default now(),
  migration_batch_id uuid,
  source_key text,
  foreign key (user_id,proposal_id) references public.proposals(user_id,id) on delete set null (proposal_id)
);
create index if not exists ledger_user_created_idx on public.ledger(user_id,created_at desc);
create index if not exists ledger_user_proposal_idx on public.ledger(user_id,proposal_id);
create unique index if not exists ledger_user_source_key_uidx on public.ledger(user_id,source_key);

-- Every exposed table is RLS-enabled and forced; all predicates bind ownership to auth.uid().
do $$
declare t text;
begin
  foreach t in array array['entities','edges','claims','proposals','ledger'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('alter table public.%I force row level security',t);
    execute format('drop policy if exists %I on public.%I',t||'_select_own',t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) is not null and user_id = (select auth.uid()))',t||'_select_own',t);
  end loop;
end $$;

drop policy if exists entities_insert_own on public.entities;
create policy entities_insert_own on public.entities for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists entities_update_own on public.entities;
create policy entities_update_own on public.entities for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists entities_delete_own on public.entities;
create policy entities_delete_own on public.entities for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists edges_insert_own on public.edges;
create policy edges_insert_own on public.edges for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists edges_update_own on public.edges;
create policy edges_update_own on public.edges for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists edges_delete_own on public.edges;
create policy edges_delete_own on public.edges for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists claims_insert_own on public.claims;
create policy claims_insert_own on public.claims for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists claims_update_own on public.claims;
create policy claims_update_own on public.claims for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists claims_delete_own on public.claims;
create policy claims_delete_own on public.claims for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists proposals_insert_own on public.proposals;
create policy proposals_insert_own on public.proposals for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists proposals_update_own on public.proposals;
create policy proposals_update_own on public.proposals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists ledger_insert_own on public.ledger;
create policy ledger_insert_own on public.ledger for insert to authenticated with check ((select auth.uid()) = user_id and actor = 'user');

revoke all on public.entities, public.edges, public.claims, public.proposals, public.ledger from anon;
revoke all on public.entities, public.edges, public.claims, public.proposals, public.ledger from authenticated;
grant select, insert, update, delete on public.entities, public.edges to authenticated;
grant select, insert, update, delete on public.claims to authenticated;
grant select, insert, update on public.proposals to authenticated;
grant select, insert on public.ledger to authenticated;
grant all on public.entities, public.edges, public.claims, public.proposals, public.ledger to service_role;

-- The JWT role is signed by Supabase Auth. A service-role Edge Function cannot
-- masquerade as a client confirmation, even though service_role bypasses RLS.
create or replace function public.guard_confirmed_claims()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  jwt_role text;
begin
  if new.state <> 'confirmed' then return new; end if;
  jwt_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '')
  );
  if jwt_role <> 'authenticated'
     or (select auth.uid()) is null
     or (select auth.uid()) <> new.user_id
     or current_user = 'service_role'
     or current_setting('app.claim_confirmation', true) is distinct from 'on' then
    raise exception 'confirmed claims require the owning authenticated client'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists claims_confirmed_client_only on public.claims;
create trigger claims_confirmed_client_only
before insert or update of state, user_id on public.claims
for each row execute function public.guard_confirmed_claims();
revoke all on function public.guard_confirmed_claims() from public, anon, authenticated, service_role;

-- Immutable append-only audit history. Undo is a new row, never an edit.
create or replace function public.reject_ledger_mutation()
returns trigger language plpgsql security invoker set search_path = ''
as $$ begin
  raise exception 'ledger is append-only; write a compensating entry instead' using errcode = '55000';
end $$;
drop trigger if exists ledger_no_update_delete on public.ledger;
create trigger ledger_no_update_delete before update or delete on public.ledger
for each row execute function public.reject_ledger_mutation();
revoke all on function public.reject_ledger_mutation() from public, anon, authenticated, service_role;

-- Historical state uses valid time; recorded_at is transaction/knowledge time.
create or replace function public.claims_as_of(p_at timestamptz)
returns setof public.claims
language sql
stable
security invoker
set search_path = ''
as $$
  select c.*
  from public.claims c
  where c.user_id = (select auth.uid())
    and c.valid_from <= p_at
    and (c.valid_to is null or c.valid_to > p_at)
    and c.deleted_at is null
  order by c.valid_from, c.recorded_at;
$$;
revoke all on function public.claims_as_of(timestamptz) from public, anon;
grant execute on function public.claims_as_of(timestamptz) to authenticated;

-- Live compatibility projection over the existing JSON workspace snapshot.
-- Faith and Qur'an tables are deliberately excluded and remain frozen/untouched.
create or replace view public.entities_v
with (security_invoker = true)
as
with rows as (
  select w.user_id, t.key as source_table, e.value as row_data
  from public.personal_os_workspaces w
  cross join lateral jsonb_each(coalesce(w.data -> 'tables','{}'::jsonb)) t
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(t.value) = 'array' then t.value else '[]'::jsonb end
  ) e(value)
  where t.key = any(array[
    'goals','projects','tasks','habits','sessions','calendar_events',
    'notes','learning_paths','learning_lessons','reading_items','reviews',
    'self_control_trackers'
  ])
)
select
  md5(user_id::text || ':' || source_table || ':' || coalesce(row_data ->> 'id', row_data ->> 'session_key', row_data ->> 'week_start', row_data ->> 'key', 'unknown'))::uuid as id,
  user_id,
  case source_table
    when 'goals' then 'goal'
    when 'projects' then 'project'
    when 'tasks' then 'task'
    when 'habits' then 'habit'
    when 'sessions' then 'event'
    when 'calendar_events' then 'event'
    when 'notes' then 'memory'
    when 'learning_paths' then 'ambition'
    when 'learning_lessons' then 'task'
    when 'reading_items' then 'note'
    when 'reviews' then 'memory'
    when 'self_control_trackers' then 'habit'
  end as kind,
  left(coalesce(nullif(row_data ->> 'title',''),nullif(row_data ->> 'name',''),nullif(row_data ->> 'focus',''),source_table),500) as title,
  row_data as body,
  source_table,
  coalesce(row_data ->> 'id',row_data ->> 'session_key',row_data ->> 'week_start',row_data ->> 'key','unknown') as source_id,
  coalesce(
    nullif(row_data ->> 'created_at','')::timestamptz,
    nullif(row_data ->> 'updated_at','')::timestamptz,
    nullif(row_data ->> 'session_date','')::date::timestamptz,
    nullif(row_data ->> 'record_date','')::date::timestamptz,
    now()
  ) as created_at,
  case when row_data ->> 'status' = 'archived' then coalesce(nullif(row_data ->> 'updated_at','')::timestamptz,now()) else null end as archived_at
from rows;
grant select on public.entities_v to authenticated;

-- Preserve the legacy workspace table contract; no old columns or rows are altered.
