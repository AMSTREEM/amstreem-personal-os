-- Step 4 backfill. DRY RUN is the default. No writes occur until dry_run is set to false.
\set dry_run true
\set batch_id '4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004'
begin;
with review_history as (
 select h.user_id,h.created_at snapshot_at,(r.value->>'id')||':'||f.key||':'||a.ordinality::text source_id,
 case when jsonb_typeof(f.value)='string' then f.value#>>'{}' else a.value#>>'{}' end claim_text
 from public.personal_os_workspace_history h
 cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'reviews','[]'::jsonb)) r(value)
 cross join lateral jsonb_each(r.value) f(key,value)
 cross join lateral jsonb_array_elements(case when jsonb_typeof(f.value)='array' then f.value when jsonb_typeof(f.value)='string' then jsonb_build_array(f.value) else '[]'::jsonb end) with ordinality a(value,ordinality)
 where f.key in ('intention','wins','challenges','lessons','next_focus')
), review_versions as (
 select user_id,source_id,claim_text,min(snapshot_at) first_seen from review_history where nullif(btrim(claim_text),'') is not null group by user_id,source_id,claim_text
)
select 'entities_v eligible' source,count(*)::bigint row_count from public.entities_v
union all select 'amstreem memories',count(*)::bigint from amstreem.memories
union all select 'amstreem memory revisions',count(*)::bigint from amstreem.memory_revisions
union all select 'historical review claims',count(*)::bigint from review_versions
union all select 'memory links and life-item parent edges',((select count(*) from amstreem.memory_links)+(select count(*) from amstreem.life_items where parent_id is not null))::bigint
union all select 'legacy proposals',count(*)::bigint from amstreem.action_log
union all select 'legacy approvals for ledger',count(*)::bigint from amstreem.action_log where status in ('approved','completed');
\if :dry_run
 select 'DRY RUN ONLY — no inserts performed' status;
\else
 insert into public.entities(id,user_id,kind,title,body,source_table,source_id,migration_batch_id,created_at,archived_at)
 select id,user_id,kind,title,body,source_table,source_id,:'batch_id'::uuid,created_at,archived_at from public.entities_v
 on conflict(user_id,source_table,source_id) do nothing;

 with revision_rows as (
  select r.*,m.created_at memory_created_at,
   md5(r.user_id::text||':amstreem.memory_revisions:'||r.id::text)::uuid claim_id,
   md5(r.user_id::text||':amstreem.memories:'||r.memory_id::text||':current')::uuid current_claim_id,
   lag(r.changed_at,1,m.created_at) over(partition by r.memory_id order by r.changed_at,r.id) valid_from,
   lead(md5(r.user_id::text||':amstreem.memory_revisions:'||r.id::text)::uuid,1,
    md5(r.user_id::text||':amstreem.memories:'||r.memory_id::text||':current')::uuid)
    over(partition by r.memory_id order by r.changed_at,r.id) next_claim_id
  from amstreem.memory_revisions r join amstreem.memories m on m.id=r.memory_id and m.user_id=r.user_id
 )
 insert into public.claims(id,user_id,entity_id,text,state,source,valid_from,valid_to,superseded_by,recorded_at,source_table,source_id,migration_batch_id)
 select r.claim_id,r.user_id,e.id,left(r.content,4000),'known',
  jsonb_build_object('kind','legacy_memory_revision','source_table','amstreem.memory_revisions','source_id',r.id),
  r.valid_from,r.changed_at,r.next_claim_id,now(),'amstreem.memory_revisions',r.id::text,:'batch_id'::uuid
 from revision_rows r left join public.entities e on e.user_id=r.user_id and e.source_table='amstreem.memories' and e.source_id=r.memory_id::text
 on conflict(user_id,source_table,source_id) do nothing;

 insert into public.claims(id,user_id,entity_id,text,state,source,valid_from,recorded_at,source_table,source_id,migration_batch_id)
 select md5(m.user_id::text||':amstreem.memories:'||m.id::text||':current')::uuid,m.user_id,e.id,left(m.content,4000),'known',
  jsonb_build_object('kind','legacy_memory','source_table','amstreem.memories','source_id',m.id,'legacy_source',m.source,
   'legacy_user_confirmed',(m.source='user_confirmed' and m.consented_at is not null),'memory_type',m.memory_type,'sensitivity',m.sensitivity),
  coalesce((select max(r.changed_at) from amstreem.memory_revisions r where r.memory_id=m.id and r.user_id=m.user_id),m.created_at),
  now(),'amstreem.memories',m.id::text||':current',:'batch_id'::uuid
 from amstreem.memories m left join public.entities e on e.user_id=m.user_id and e.source_table='amstreem.memories' and e.source_id=m.id::text
 on conflict(user_id,source_table,source_id) do nothing;

 with review_history as (
  select h.user_id,h.created_at snapshot_at,(r.value->>'id')||':'||f.key||':'||a.ordinality::text source_id,
   case when jsonb_typeof(f.value)='string' then f.value#>>'{}' else a.value#>>'{}' end claim_text
  from public.personal_os_workspace_history h
  cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'reviews','[]'::jsonb)) r(value)
  cross join lateral jsonb_each(r.value) f(key,value)
  cross join lateral jsonb_array_elements(case when jsonb_typeof(f.value)='array' then f.value when jsonb_typeof(f.value)='string' then jsonb_build_array(f.value) else '[]'::jsonb end) with ordinality a(value,ordinality)
  where f.key in ('intention','wins','challenges','lessons','next_focus')
 ), review_versions as (
  select user_id,source_id,claim_text,min(snapshot_at) first_seen from review_history where nullif(btrim(claim_text),'') is not null group by user_id,source_id,claim_text
 )
 insert into public.claims(user_id,entity_id,text,state,source,valid_from,recorded_at,source_table,source_id,migration_batch_id)
 select v.user_id,e.id,left(v.claim_text,4000),'known',jsonb_build_object('kind','workspace_review_history','source_id',v.source_id),
  v.first_seen,now(),'workspace_reviews',v.source_id||':'||substr(md5(v.claim_text),1,8),:'batch_id'::uuid
 from review_versions v left join public.entities e on e.user_id=v.user_id and e.source_table='reviews' and e.source_id=split_part(v.source_id,':',1)
 on conflict(user_id,source_table,source_id) do nothing;

 insert into public.edges(user_id,src,dst,type,source_key,migration_batch_id)
 select l.user_id,mem.id,life.id,'relates','amstreem.memory_links:'||l.id::text,:'batch_id'::uuid
 from amstreem.memory_links l
 join public.entities mem on mem.user_id=l.user_id and mem.source_table='amstreem.memories' and mem.source_id=l.memory_id::text
 join public.entities life on life.user_id=l.user_id and life.source_table='amstreem.life_items' and life.source_id=l.life_item_id::text
 on conflict(user_id,source_key) do nothing;

 insert into public.edges(user_id,src,dst,type,source_key,migration_batch_id)
 select child.user_id,parent.id,child.id,'serves','amstreem.life_items:parent:'||child.source_id,:'batch_id'::uuid
 from public.entities child join amstreem.life_items li on li.id::text=child.source_id and li.user_id=child.user_id
 join public.entities parent on parent.user_id=child.user_id and parent.source_table='amstreem.life_items' and parent.source_id=li.parent_id::text
 where child.source_table='amstreem.life_items' and li.parent_id is not null
 on conflict(user_id,source_key) do nothing;

 insert into public.edges(user_id,src,dst,type,source_key,migration_batch_id)
 select child.user_id,parent.id,child.id,'serves',child.source_table||':'||child.source_id||':serves:'||parent.source_table||':'||parent.source_id,:'batch_id'::uuid
 from public.entities child join public.entities parent on parent.user_id=child.user_id
 where (child.source_table='projects' and child.body->>'goal_id'=parent.source_id and parent.source_table='goals')
 or (child.source_table='tasks' and child.body->>'project_id'=parent.source_id and parent.source_table='projects')
 or (child.source_table='tasks' and child.body->>'goal_id'=parent.source_id and parent.source_table='goals')
 on conflict(user_id,source_key) do nothing;

 insert into public.proposals(id,user_id,kind,payload,diff,risk,status,created_at,updated_at,migration_batch_id)
 select md5(a.user_id::text||':amstreem.action_log:'||a.id::text)::uuid,a.user_id,a.action_type,
  jsonb_build_object('target_id',a.target_id,'target_title',a.target_title,'permission_mode',a.permission_mode),
  jsonb_build_object('explanation',a.explanation,'failure_message',a.failure_message),'medium',
  case a.status when 'awaiting_approval' then 'pending' when 'approved' then 'approved' when 'completed' then 'approved' else 'rejected' end,
  a.created_at,a.updated_at,:'batch_id'::uuid
 from amstreem.action_log a on conflict(user_id,id) do nothing;

 insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,created_at,migration_batch_id,source_key)
 select a.user_id,md5(a.user_id::text||':amstreem.action_log:'||a.id::text)::uuid,
  jsonb_build_object('action_type',a.action_type,'target_id',a.target_id,'target_title',a.target_title,'status',a.status,'approved_at',a.approved_at,'completed_at',a.completed_at),
  '{}'::jsonb,'user',coalesce(a.approved_at,a.completed_at,a.updated_at,a.created_at),:'batch_id'::uuid,'amstreem.action_log:'||a.id::text
 from amstreem.action_log a where a.status in ('approved','completed') on conflict(user_id,source_key) do nothing;
 select 'BACKFILL COMPLETE' status,:'batch_id'::uuid migration_batch_id;
\endif
commit;
