-- Step 4 backfill. Default is dry-run; no rows are written unless explicitly changed to false.
\set dry_run true
\set batch_id '4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004'

begin;
create temporary table step4_backfill_counts as
select 'entities_v eligible' as source, count(*)::bigint as row_count from public.entities_v
union all
select 'notes eligible for known claims', count(*)::bigint
from public.personal_os_workspaces w
cross join lateral jsonb_array_elements(coalesce(w.data->'tables'->'notes','[]'::jsonb)) n
where nullif(coalesce(n->>'title',n->>'content',n->>'body'), '') is not null
union all
select 'legacy approvals eligible', 0::bigint; -- no approval source exists in the inspected schema.
select source, row_count from step4_backfill_counts order by source;

\if :dry_run
  select 'DRY RUN ONLY — no inserts performed' as status;
\else
  insert into public.entities(id,user_id,kind,title,body,source_table,source_id,migration_batch_id,created_at,archived_at)
  select id,user_id,kind,title,body,source_table,source_id, :'batch_id'::uuid,created_at,archived_at
  from public.entities_v
  on conflict (user_id,source_table,source_id) do nothing;

  insert into public.claims(user_id,entity_id,text,state,source,valid_from,recorded_at,source_table,source_id,migration_batch_id)
  select e.user_id,e.id,
    left(coalesce(nullif(n.value->>'title',''),nullif(n.value->>'content',''),nullif(n.value->>'body','')),4000),
    'known',
    jsonb_build_object('kind','legacy_note','table','notes','id',n.value->>'id'),
    coalesce(nullif(n.value->>'created_at','')::timestamptz,now()),
    now(),'notes',n.value->>'id', :'batch_id'::uuid
  from public.personal_os_workspaces w
  cross join lateral jsonb_array_elements(coalesce(w.data->'tables'->'notes','[]'::jsonb)) n(value)
  join public.entities e on e.user_id=w.user_id and e.source_table='notes' and e.source_id=n.value->>'id'
  where nullif(coalesce(n.value->>'title',n.value->>'content',n.value->>'body'), '') is not null
  on conflict (user_id,source_table,source_id) do nothing;

  -- Existing relationships are imported only where both endpoints are present.
  insert into public.edges(user_id,src,dst,type,source_key,migration_batch_id)
  select child.user_id,parent.id,child.id,'serves',
         child.source_table||':'||child.source_id||':serves:'||parent.source_table||':'||parent.source_id,
         :'batch_id'::uuid
  from public.entities child
  join public.entities parent on parent.user_id=child.user_id
  where (child.source_table='projects' and child.body->>'goal_id'=parent.source_id and parent.source_table='goals')
     or (child.source_table='tasks' and child.body->>'project_id'=parent.source_id and parent.source_table='projects')
     or (child.source_table='tasks' and child.body->>'goal_id'=parent.source_id and parent.source_table='goals')
  on conflict (user_id,source_key) do nothing;

  select 'BACKFILL COMPLETE' as status, :'batch_id'::uuid as migration_batch_id;
\endif
commit;
