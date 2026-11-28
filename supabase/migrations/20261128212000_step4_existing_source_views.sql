create or replace view public.entities_v with (security_invoker = true) as
with snapshot_rows as (
 select w.user_id,t.key source_table,e.value row_data
 from public.personal_os_workspaces w
 cross join lateral jsonb_each(coalesce(w.data->'tables','{}'::jsonb)) t
 cross join lateral jsonb_array_elements(case when jsonb_typeof(t.value)='array' then t.value else '[]'::jsonb end) e(value)
 where t.key=any(array['goals','projects','tasks','habits','sessions','calendar_events','notes','learning_paths','learning_lessons','reading_items','reviews','self_control_trackers'])
), snapshot_entities as (
 select md5(user_id::text||':'||source_table||':'||coalesce(row_data->>'id',row_data->>'session_key',row_data->>'week_start',row_data->>'key','unknown'))::uuid id,
 user_id,
 case source_table when 'goals' then 'goal' when 'projects' then 'project' when 'tasks' then 'task' when 'habits' then 'habit'
 when 'sessions' then 'event' when 'calendar_events' then 'event' when 'notes' then 'memory' when 'learning_paths' then 'ambition'
 when 'learning_lessons' then 'task' when 'reading_items' then 'note' when 'reviews' then 'memory' when 'self_control_trackers' then 'habit' end kind,
 left(coalesce(nullif(row_data->>'title',''),nullif(row_data->>'name',''),nullif(row_data->>'focus',''),source_table),500) title,
 row_data body,source_table,
 coalesce(row_data->>'id',row_data->>'session_key',row_data->>'week_start',row_data->>'key','unknown') source_id,
 coalesce(nullif(row_data->>'created_at','')::timestamptz,nullif(row_data->>'updated_at','')::timestamptz,
 nullif(row_data->>'session_date','')::date::timestamptz,nullif(row_data->>'record_date','')::date::timestamptz,now()) created_at,
 case when row_data->>'status'='archived' then coalesce(nullif(row_data->>'updated_at','')::timestamptz,now()) else null end archived_at
 from snapshot_rows
), relational_entities as (
 select md5(user_id::text||':amstreem.life_items:'||id::text)::uuid id,user_id,kind,title,
 jsonb_build_object('description',description,'status',status,'priority',priority,'due_date',due_date,'completed_at',completed_at,'parent_id',parent_id) body,
 'amstreem.life_items'::text source_table,id::text source_id,created_at,
 case when status='archived' then updated_at else null end archived_at
 from amstreem.life_items
 union all
 select md5(user_id::text||':amstreem.memories:'||id::text)::uuid,user_id,'memory',left(content,500),
 jsonb_build_object('content',content,'memory_type',memory_type,'sensitivity',sensitivity,'source',source,'consented_at',consented_at,'reviewed_at',reviewed_at),
 'amstreem.memories',id::text,created_at,null::timestamptz from amstreem.memories
 union all
 select md5(user_id::text||':amstreem.habits:'||id::text)::uuid,user_id,'habit',left(title,500),
 jsonb_build_object('intention',intention,'weekdays',weekdays,'active',active),'amstreem.habits',id::text,created_at,null::timestamptz from amstreem.habits
 union all
 select md5(user_id::text||':amstreem.time_blocks:'||id::text)::uuid,user_id,'event',left(title,500),
 jsonb_build_object('block_date',block_date,'category',category,'start_time',start_time,'end_time',end_time,'notes',notes),
 'amstreem.time_blocks',id::text,created_at,null::timestamptz from amstreem.time_blocks
 union all
 select md5(user_id::text||':amstreem.routine_templates:'||id::text)::uuid,user_id,'event',left(title,500),
 jsonb_build_object('category',category,'weekdays',weekdays,'start_time',start_time,'end_time',end_time,'notes',notes,'active',active),
 'amstreem.routine_templates',id::text,created_at,null::timestamptz from amstreem.routine_templates
)
select id,user_id,kind,title,body,source_table,source_id,created_at,archived_at from snapshot_entities
union all
select id,user_id,kind,title,body,source_table,source_id,created_at,archived_at from relational_entities;
grant select on public.entities_v to authenticated;
