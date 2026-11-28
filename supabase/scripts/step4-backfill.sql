-- Step 4 backfill. Default is dry-run; no rows are written unless explicitly changed to false.
\set dry_run true
\set batch_id '4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004'

begin;
create temporary table step4_backfill_counts as
with history_memory as (
  select h.user_id, h.created_at as snapshot_at, 'notes'::text as source_table,
    n.value->>'id' as source_id,
    coalesce(nullif(n.value->>'title',''),nullif(n.value->>'content',''),nullif(n.value->>'body','')) as claim_text
  from public.personal_os_workspace_history h
  cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'notes','[]'::jsonb)) n(value)
  union all
  select h.user_id,h.created_at,'reviews',(r.value->>'id')||':'||f.key||':'||a.ordinality::text,
    case when jsonb_typeof(f.value)='string' then f.value #>> '{}' else a.value #>> '{}' end
  from public.personal_os_workspace_history h
  cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'reviews','[]'::jsonb)) r(value)
  cross join lateral jsonb_each(r.value) f(key,value)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(f.value)='array' then f.value
         when jsonb_typeof(f.value)='string' then jsonb_build_array(f.value)
         else '[]'::jsonb end
  ) with ordinality a(value,ordinality)
  where f.key in ('intention','wins','challenges','lessons','next_focus')
)
select 'entities_v eligible' as source, count(*)::bigint as row_count from public.entities_v
union all
select 'historical memory claim versions', count(*)::bigint from history_memory where nullif(btrim(claim_text),'') is not null
union all
select 'legacy approvals eligible', 0::bigint; -- inspected schema has no legacy approval table.
select source, row_count from step4_backfill_counts order by source;

\if :dry_run
  select 'DRY RUN ONLY — no inserts performed' as status;
\else
  insert into public.entities(id,user_id,kind,title,body,source_table,source_id,migration_batch_id,created_at,archived_at)
  select id,user_id,kind,title,body,source_table,source_id, :'batch_id'::uuid,created_at,archived_at
  from public.entities_v
  on conflict (user_id,source_table,source_id) do nothing;

  with history_memory as (
    select h.user_id,h.created_at as snapshot_at,'notes'::text as source_table,
      n.value->>'id' as source_id,
      coalesce(nullif(n.value->>'title',''),nullif(n.value->>'content',''),nullif(n.value->>'body','')) as claim_text,
      coalesce(nullif(n.value->>'created_at','')::timestamptz,h.created_at) as original_at
    from public.personal_os_workspace_history h
    cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'notes','[]'::jsonb)) n(value)
    union all
    select h.user_id,h.created_at,'reviews',(r.value->>'id')||':'||f.key||':'||a.ordinality::text,
      case when jsonb_typeof(f.value)='string' then f.value #>> '{}' else a.value #>> '{}' end,
      h.created_at
    from public.personal_os_workspace_history h
    cross join lateral jsonb_array_elements(coalesce(h.snapshot->'tables'->'reviews','[]'::jsonb)) r(value)
    cross join lateral jsonb_each(r.value) f(key,value)
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(f.value)='array' then f.value
           when jsonb_typeof(f.value)='string' then jsonb_build_array(f.value)
           else '[]'::jsonb end
    ) with ordinality a(value,ordinality)
    where f.key in ('intention','wins','challenges','lessons','next_focus')
  ), versions as (
    select user_id,source_table,source_id,claim_text,min(snapshot_at) as first_seen,min(original_at) as original_at
    from history_memory where nullif(btrim(claim_text),'') is not null and source_id is not null
    group by user_id,source_table,source_id,claim_text
  ), sequenced as (
    select v.*,
      md5(v.user_id::text||':'||v.source_table||':'||v.source_id||':'||v.claim_text)::uuid as claim_id,
      lead(md5(v.user_id::text||':'||v.source_table||':'||v.source_id||':'||v.claim_text)::uuid)
        over(partition by v.user_id,v.source_table,v.source_id order by v.first_seen,v.claim_text) as next_claim_id,
      row_number() over(partition by v.user_id,v.source_table,v.source_id order by v.first_seen,v.claim_text) as version_number,
      lead(v.first_seen) over(partition by v.user_id,v.source_table,v.source_id order by v.first_seen,v.claim_text) as next_seen
    from versions v
  )
  insert into public.claims(id,user_id,entity_id,text,state,source,valid_from,valid_to,superseded_by,recorded_at,source_table,source_id,migration_batch_id)
  select s.claim_id,s.user_id,e.id,left(s.claim_text,4000),'known',
    jsonb_build_object('kind','legacy_memory','table',s.source_table,'id',s.source_id,'history_backfill',true),
    case when s.version_number=1 then s.original_at else s.first_seen end,s.next_seen,s.next_claim_id,now(),s.source_table,s.source_id||':'||substr(s.claim_id::text,1,8),:'batch_id'::uuid
  from sequenced s
  left join public.entities e on e.user_id=s.user_id and e.source_table=s.source_table and e.source_id=case when s.source_table='reviews' then split_part(s.source_id,':',1) else s.source_id end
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
