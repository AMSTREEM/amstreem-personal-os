-- Additive graph kernel for Clean Start. Never drops or renames legacy tables.
create schema if not exists amstreem;
create table if not exists amstreem.entities (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('ambition','goal','project','task','habit','event','note','decision','memory')),
 title text not null check(char_length(title) between 1 and 500),
 body jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 archived_at timestamptz
);
create table if not exists amstreem.edges (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 src uuid not null references amstreem.entities(id) on delete cascade,
 dst uuid not null references amstreem.entities(id) on delete cascade,
 type text not null check(type in ('serves','blocks','relates','conflicts','derived_from')),
 weight real not null default 1 check(weight between 0 and 1),
 created_at timestamptz not null default now(),
 constraint edges_no_self_loop check(src<>dst),
 unique(user_id,src,dst,type)
);
create table if not exists amstreem.claims (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 entity_id uuid references amstreem.entities(id) on delete set null,
 text text not null check(char_length(text) between 1 and 8000),
 state text not null check(state in ('confirmed','known','observed','suspected','recommended')),
 source jsonb not null default '{}'::jsonb,
 confidence real check(confidence between 0 and 1),
 valid_from timestamptz not null default now(),
 valid_to timestamptz,
 recorded_at timestamptz not null default now(),
 review_after timestamptz,
 superseded_by uuid references amstreem.claims(id) on delete set null,
 check(valid_to is null or valid_to>valid_from)
);
create table if not exists amstreem.proposals (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null,
 payload jsonb not null default '{}'::jsonb,
 diff jsonb not null default '{}'::jsonb,
 reason_claim_id uuid references amstreem.claims(id) on delete set null,
 risk text not null default 'medium' check(risk in ('low','medium','high')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','applied','undone','failed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists amstreem.ledger (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 proposal_id uuid references amstreem.proposals(id) on delete set null,
 result jsonb not null default '{}'::jsonb,
 undo_payload jsonb not null default '{}'::jsonb,
 actor text not null check(actor in ('user','system','ai')),
 created_at timestamptz not null default now()
);
create index if not exists entities_owner_kind_idx on amstreem.entities(user_id,kind,created_at desc);
create index if not exists edges_owner_src_idx on amstreem.edges(user_id,src);
create index if not exists edges_owner_dst_idx on amstreem.edges(user_id,dst);
create index if not exists claims_entity_valid_idx on amstreem.claims(entity_id,valid_from desc);
create index if not exists claims_owner_recorded_idx on amstreem.claims(user_id,recorded_at desc);
create index if not exists proposals_owner_status_idx on amstreem.proposals(user_id,status,created_at desc);
create index if not exists ledger_owner_created_idx on amstreem.ledger(user_id,created_at desc);
alter table amstreem.entities enable row level security;
alter table amstreem.edges enable row level security;
alter table amstreem.claims enable row level security;
alter table amstreem.proposals enable row level security;
alter table amstreem.ledger enable row level security;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='amstreem' and tablename='entities' and policyname='entities_owner_all') then
  create policy entities_owner_all on amstreem.entities for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='amstreem' and tablename='edges' and policyname='edges_owner_all') then
  create policy edges_owner_all on amstreem.edges for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='amstreem' and tablename='claims' and policyname='claims_owner_all') then
  create policy claims_owner_all on amstreem.claims for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='amstreem' and tablename='proposals' and policyname='proposals_owner_all') then
  create policy proposals_owner_all on amstreem.proposals for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
 end if;
 if not exists(select 1 from pg_policies where schemaname='amstreem' and tablename='ledger' and policyname='ledger_owner_all') then
  create policy ledger_owner_all on amstreem.ledger for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
 end if;
end $$;
grant usage on schema amstreem to authenticated;
grant select,insert,update,delete on amstreem.entities,amstreem.edges,amstreem.claims,amstreem.proposals,amstreem.ledger to authenticated;
revoke all on amstreem.entities,amstreem.edges,amstreem.claims,amstreem.proposals,amstreem.ledger from anon;

-- Service-role AI gateways cannot create or promote confirmed claims.
create or replace function amstreem.guard_confirmed_claims()
returns trigger language plpgsql security invoker set search_path=pg_catalog,amstreem as $$
begin
 if coalesce(auth.role(),'')='service_role' and new.state='confirmed' then
  raise exception 'AI/service-role writes cannot create confirmed claims' using errcode='42501';
 end if;
 return new;
end $$;
drop trigger if exists claims_guard_confirmed on amstreem.claims;
create trigger claims_guard_confirmed before insert or update of state on amstreem.claims
for each row execute function amstreem.guard_confirmed_claims();

create or replace function amstreem.claims_as_of(p_at timestamptz)
returns setof amstreem.claims language sql stable security invoker set search_path=pg_catalog,amstreem as $$
 select c.* from amstreem.claims c
 where c.user_id=(select auth.uid())
   and c.valid_from<=p_at and (c.valid_to is null or c.valid_to>p_at)
 order by c.recorded_at desc
$$;

-- Additive compatibility view. Legacy rows remain the source of truth during migration.
create or replace view amstreem.entities_v with (security_invoker=true) as
 select id,user_id,kind,title,jsonb_build_object('description',description,'status',status,'priority',priority,'due_date',due_date,'parent_id',parent_id) as body,created_at, null::timestamptz as archived_at
 from amstreem.life_items
 union all
 select id,user_id,'habit'::text as kind,title,jsonb_build_object('intention',intention,'weekdays',weekdays,'active',active) as body,created_at,null::timestamptz as archived_at
 from amstreem.habits
 union all
 select id,user_id,'memory'::text as kind,left(content,500) as title,jsonb_build_object('content',content,'memory_type',memory_type,'source',source) as body,created_at,null::timestamptz as archived_at
 from amstreem.memories;
