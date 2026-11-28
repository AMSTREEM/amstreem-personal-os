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

-- Explicit user action records a decision, its confirmed claim, and its thread
-- node atomically. AI/mock functions never call this privileged confirmation path.
create or replace function public.record_intelligence_decision(
 p_text text,p_review_after timestamptz,p_parent_id uuid default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
 v_user_id uuid := (select auth.uid());
 v_role text := coalesce(
   nullif(current_setting('request.jwt.claim.role',true),''),
   nullif(current_setting('request.jwt.claims',true)::jsonb->>'role','')
 );
 v_entity_id uuid := gen_random_uuid();
 v_claim_id uuid := gen_random_uuid();
 v_node_id uuid := gen_random_uuid();
 v_now timestamptz := now();
begin
 if v_user_id is null or v_role <> 'authenticated' or current_user='service_role' then
   raise exception 'decision recording requires the owning authenticated client' using errcode='42501';
 end if;
 if p_text is null or char_length(btrim(p_text)) not between 1 and 4000 then
   raise exception 'decision text is required' using errcode='22023';
 end if;
 if p_review_after is null or p_review_after <= v_now then
   raise exception 'review date must be in the future' using errcode='22023';
 end if;

 insert into public.entities(id,user_id,kind,title,body)
 values(v_entity_id,v_user_id,'decision',left(btrim(p_text),500),
   jsonb_build_object('review_after',p_review_after,'recorded_from','intelligence_decision_frame'));

 perform set_config('app.claim_confirmation','on',true);
 insert into public.claims(id,user_id,entity_id,text,state,source,confidence,valid_from,recorded_at,review_after)
 values(v_claim_id,v_user_id,v_entity_id,btrim(p_text),'confirmed',
   jsonb_build_object('kind','decision_frame','verified_by','user','thread_node_id',v_node_id),
   1,v_now,v_now,p_review_after);
 perform set_config('app.claim_confirmation','off',true);

 insert into public.intelligence_thread_nodes(id,user_id,parent_id,role,content,context,metadata,created_at)
 values(v_node_id,v_user_id,p_parent_id,'decision',btrim(p_text),'[]'::jsonb,
   jsonb_build_object('entity_id',v_entity_id,'claim_id',v_claim_id,'review_after',p_review_after),v_now);

 return jsonb_build_object('entity_id',v_entity_id,'claim_id',v_claim_id,'thread_node_id',v_node_id);
end;
$$;
revoke all on function public.record_intelligence_decision(text,timestamptz,uuid) from public,anon;
grant execute on function public.record_intelligence_decision(text,timestamptz,uuid) to authenticated;
