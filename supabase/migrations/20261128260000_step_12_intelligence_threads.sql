-- Step 12: persistent, branching conversation history. Forks are new child nodes;
-- existing nodes are never rewritten or deleted by the Intelligence client.
create table if not exists public.intelligence_thread_nodes(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 parent_id uuid,
 role text not null check(role in ('user','assistant','decision')),
 content text not null check(char_length(content) between 1 and 12000),
 context jsonb not null default '[]'::jsonb check(jsonb_typeof(context)='array'),
 metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
 created_at timestamptz not null default now(),
 unique(user_id,id),
 foreign key(user_id,parent_id) references public.intelligence_thread_nodes(user_id,id) on delete restrict
);
create index if not exists intelligence_nodes_user_created_idx on public.intelligence_thread_nodes(user_id,created_at,id);
create index if not exists intelligence_nodes_user_parent_idx on public.intelligence_thread_nodes(user_id,parent_id);
alter table public.intelligence_thread_nodes enable row level security;
alter table public.intelligence_thread_nodes force row level security;
drop policy if exists intelligence_nodes_select_own on public.intelligence_thread_nodes;
create policy intelligence_nodes_select_own on public.intelligence_thread_nodes for select to authenticated using((select auth.uid())=user_id);
drop policy if exists intelligence_nodes_insert_own on public.intelligence_thread_nodes;
create policy intelligence_nodes_insert_own on public.intelligence_thread_nodes for insert to authenticated with check((select auth.uid())=user_id);
revoke all on public.intelligence_thread_nodes from anon;
revoke all on public.intelligence_thread_nodes from authenticated;
grant select,insert on public.intelligence_thread_nodes to authenticated;
