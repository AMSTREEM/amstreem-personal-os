-- STEP 10 AIRLOCK EXTENSION — STAGING ONLY
-- No tables or columns are created or altered by this migration.
-- This adds one private row-writer and one rejection RPC, and extends the existing
-- apply/undo RPCs to cover the app's existing RLS-protected relational tables.
-- Apply only after explicit owner approval and a transaction dry-run.

create or replace function public.airlock_write_relational(
  p_table text,
  p_user_id uuid,
  p_entity_id uuid,
  p_expected jsonb,
  p_replacement jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_current jsonb;
  v_expected jsonb := coalesce(p_expected, 'null'::jsonb);
  v_replacement jsonb := coalesce(p_replacement, 'null'::jsonb);
  v_result jsonb;
  v_life amstreem.life_items%rowtype;
  v_time amstreem.time_blocks%rowtype;
  v_routine amstreem.routine_templates%rowtype;
  v_habit amstreem.habits%rowtype;
  v_entry amstreem.habit_entries%rowtype;
  v_parent_kind text;
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    raise exception 'Not authorized';
  end if;
  if v_expected = 'null'::jsonb and v_replacement = 'null'::jsonb then raise exception 'No-op Airlock change'; end if;

  if p_table = 'life_items' then
    select to_jsonb(t) into v_current
    from amstreem.life_items as t
    where t.id = p_entity_id and t.user_id = p_user_id
    for update;
    v_current := coalesce(v_current, 'null'::jsonb);
    if v_current is distinct from v_expected then raise exception 'Stale life item; refresh before applying'; end if;
    if v_replacement = 'null'::jsonb then
      if exists (select 1 from amstreem.life_items child where child.parent_id=p_entity_id and child.user_id=p_user_id) then raise exception 'Archive this parent instead of deleting it while it has children'; end if;
      if v_current <> 'null'::jsonb then delete from amstreem.life_items where id = p_entity_id and user_id = p_user_id; end if;
      return 'null'::jsonb;
    end if;
    if v_replacement->>'id' is distinct from p_entity_id::text then raise exception 'Entity ID mismatch'; end if;
    v_life := jsonb_populate_record(null::amstreem.life_items, v_replacement);
    if v_life.parent_id is not null then
      select p.kind into v_parent_kind from amstreem.life_items p where p.id=v_life.parent_id and p.user_id=p_user_id;
      if not found then raise exception 'Parent item is not owned by this account'; end if;
      if v_life.parent_id=p_entity_id or (v_life.kind='project' and v_parent_kind<>'goal') or (v_life.kind='task' and v_parent_kind not in ('goal','project')) or v_life.kind='goal' then
        raise exception 'Invalid life-item parent relationship';
      end if;
    end if;
    if v_current = 'null'::jsonb then
      insert into amstreem.life_items as t (id,user_id,parent_id,kind,title,description,status,priority,due_date,completed_at,created_at,updated_at)
      values (p_entity_id,p_user_id,v_life.parent_id,v_life.kind,v_life.title,coalesce(v_life.description,''),coalesce(v_life.status,'active'),coalesce(v_life.priority,'normal'),v_life.due_date,v_life.completed_at,coalesce(v_life.created_at,now()),coalesce(v_life.updated_at,now()))
      returning to_jsonb(t) into v_result;
    else
      update amstreem.life_items as t set
        parent_id=v_life.parent_id, kind=v_life.kind, title=v_life.title,
        description=coalesce(v_life.description,''), status=coalesce(v_life.status,'active'),
        priority=coalesce(v_life.priority,'normal'), due_date=v_life.due_date,
        completed_at=v_life.completed_at, updated_at=coalesce(v_life.updated_at,now())
      where t.id=p_entity_id and t.user_id=p_user_id
      returning to_jsonb(t) into v_result;
    end if;
    return v_result;

  elsif p_table = 'time_blocks' then
    select to_jsonb(t) into v_current from amstreem.time_blocks as t
    where t.id=p_entity_id and t.user_id=p_user_id for update;
    v_current := coalesce(v_current, 'null'::jsonb);
    if v_current is distinct from v_expected then raise exception 'Stale time block; refresh before applying'; end if;
    if v_replacement = 'null'::jsonb then
      if v_current <> 'null'::jsonb then delete from amstreem.time_blocks where id=p_entity_id and user_id=p_user_id; end if;
      return 'null'::jsonb;
    end if;
    if v_replacement->>'id' is distinct from p_entity_id::text then raise exception 'Entity ID mismatch'; end if;
    v_time := jsonb_populate_record(null::amstreem.time_blocks, v_replacement);
    if v_current = 'null'::jsonb then
      insert into amstreem.time_blocks as t (id,user_id,block_date,title,category,start_time,end_time,notes,created_at,updated_at)
      values (p_entity_id,p_user_id,v_time.block_date,v_time.title,coalesce(v_time.category,'personal'),v_time.start_time,v_time.end_time,coalesce(v_time.notes,''),coalesce(v_time.created_at,now()),coalesce(v_time.updated_at,now()))
      returning to_jsonb(t) into v_result;
    else
      update amstreem.time_blocks as t set
        block_date=v_time.block_date,title=v_time.title,category=coalesce(v_time.category,'personal'),
        start_time=v_time.start_time,end_time=v_time.end_time,notes=coalesce(v_time.notes,''),
        updated_at=coalesce(v_time.updated_at,now())
      where t.id=p_entity_id and t.user_id=p_user_id
      returning to_jsonb(t) into v_result;
    end if;
    return v_result;

  elsif p_table = 'routine_templates' then
    select to_jsonb(t) into v_current from amstreem.routine_templates as t
    where t.id=p_entity_id and t.user_id=p_user_id for update;
    v_current := coalesce(v_current, 'null'::jsonb);
    if v_current is distinct from v_expected then raise exception 'Stale routine; refresh before applying'; end if;
    if v_replacement = 'null'::jsonb then
      if v_current <> 'null'::jsonb then delete from amstreem.routine_templates where id=p_entity_id and user_id=p_user_id; end if;
      return 'null'::jsonb;
    end if;
    if v_replacement->>'id' is distinct from p_entity_id::text then raise exception 'Entity ID mismatch'; end if;
    v_routine := jsonb_populate_record(null::amstreem.routine_templates, v_replacement);
    if v_current = 'null'::jsonb then
      insert into amstreem.routine_templates as t (id,user_id,title,category,weekdays,start_time,end_time,notes,active,created_at,updated_at)
      values (p_entity_id,p_user_id,v_routine.title,coalesce(v_routine.category,'personal'),v_routine.weekdays,v_routine.start_time,v_routine.end_time,coalesce(v_routine.notes,''),coalesce(v_routine.active,true),coalesce(v_routine.created_at,now()),coalesce(v_routine.updated_at,now()))
      returning to_jsonb(t) into v_result;
    else
      update amstreem.routine_templates as t set
        title=v_routine.title,category=coalesce(v_routine.category,'personal'),weekdays=v_routine.weekdays,
        start_time=v_routine.start_time,end_time=v_routine.end_time,notes=coalesce(v_routine.notes,''),
        active=coalesce(v_routine.active,true),updated_at=coalesce(v_routine.updated_at,now())
      where t.id=p_entity_id and t.user_id=p_user_id
      returning to_jsonb(t) into v_result;
    end if;
    return v_result;

  elsif p_table = 'habit_records' then
    select to_jsonb(t) into v_current from amstreem.habits as t
    where t.id=p_entity_id and t.user_id=p_user_id for update;
    v_current := coalesce(v_current, 'null'::jsonb);
    if v_current is distinct from v_expected then raise exception 'Stale habit; refresh before applying'; end if;
    if v_replacement = 'null'::jsonb then
      if exists (select 1 from amstreem.habit_entries e where e.habit_id=p_entity_id and e.user_id=p_user_id) then raise exception 'Pause this habit instead of deleting it while it has check-ins'; end if;
      if v_current <> 'null'::jsonb then delete from amstreem.habits where id=p_entity_id and user_id=p_user_id; end if;
      return 'null'::jsonb;
    end if;
    if v_replacement->>'id' is distinct from p_entity_id::text then raise exception 'Entity ID mismatch'; end if;
    v_habit := jsonb_populate_record(null::amstreem.habits, v_replacement);
    if v_current = 'null'::jsonb then
      insert into amstreem.habits as t (id,user_id,title,intention,weekdays,active,created_at,updated_at)
      values (p_entity_id,p_user_id,v_habit.title,coalesce(v_habit.intention,''),v_habit.weekdays,coalesce(v_habit.active,true),coalesce(v_habit.created_at,now()),coalesce(v_habit.updated_at,now()))
      returning to_jsonb(t) into v_result;
    else
      update amstreem.habits as t set
        title=v_habit.title,intention=coalesce(v_habit.intention,''),weekdays=v_habit.weekdays,
        active=coalesce(v_habit.active,true),updated_at=coalesce(v_habit.updated_at,now())
      where t.id=p_entity_id and t.user_id=p_user_id
      returning to_jsonb(t) into v_result;
    end if;
    return v_result;

  elsif p_table = 'habit_entries' then
    select to_jsonb(t) into v_current from amstreem.habit_entries as t
    where t.id=p_entity_id and t.user_id=p_user_id for update;
    v_current := coalesce(v_current, 'null'::jsonb);
    if v_current is distinct from v_expected then raise exception 'Stale habit entry; refresh before applying'; end if;
    if v_replacement = 'null'::jsonb then
      if v_current <> 'null'::jsonb then delete from amstreem.habit_entries where id=p_entity_id and user_id=p_user_id; end if;
      return 'null'::jsonb;
    end if;
    if v_replacement->>'id' is distinct from p_entity_id::text then raise exception 'Entity ID mismatch'; end if;
    v_entry := jsonb_populate_record(null::amstreem.habit_entries, v_replacement);
    if not exists (select 1 from amstreem.habits h where h.id=v_entry.habit_id and h.user_id=p_user_id) then raise exception 'Habit is not owned by this account'; end if;
    if v_current = 'null'::jsonb then
      insert into amstreem.habit_entries as t (id,habit_id,user_id,entry_date,note,completed_at,created_at)
      values (p_entity_id,v_entry.habit_id,p_user_id,v_entry.entry_date,coalesce(v_entry.note,''),coalesce(v_entry.completed_at,now()),coalesce(v_entry.created_at,now()))
      returning to_jsonb(t) into v_result;
    else
      update amstreem.habit_entries as t set
        habit_id=v_entry.habit_id,entry_date=v_entry.entry_date,note=coalesce(v_entry.note,''),
        completed_at=coalesce(v_entry.completed_at,now())
      where t.id=p_entity_id and t.user_id=p_user_id
      returning to_jsonb(t) into v_result;
    end if;
    return v_result;
  end if;

  raise exception 'Unsupported relational Airlock target: %', p_table;
end;
$function$;

revoke all on function public.airlock_write_relational(text,uuid,uuid,jsonb,jsonb) from public, anon, authenticated;

create or replace function public.apply_airlock_proposal(p_proposal_id uuid)
returns public.ledger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_proposal public.proposals%rowtype;
  v_workspace public.personal_os_workspaces%rowtype;
  v_table text;
  v_entity_id uuid;
  v_expected jsonb;
  v_replacement jsonb;
  v_rows jsonb;
  v_current jsonb;
  v_before jsonb;
  v_after jsonb;
  v_undo jsonb;
  v_index bigint;
  v_found boolean;
  v_parent_kind text;
  v_parent_source_id text;
  v_parent_table text;
  v_parent_exists boolean;
  v_ledger public.ledger%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  select * into v_proposal from public.proposals
  where id=p_proposal_id and user_id=v_user for update;
  if not found then raise exception 'Proposal not found'; end if;
  if v_proposal.status <> 'pending' then raise exception 'Proposal is no longer pending'; end if;

  v_table := v_proposal.payload->>'table';
  v_entity_id := nullif(v_proposal.payload->>'entity_id','')::uuid;
  v_expected := coalesce(v_proposal.payload->'before','null'::jsonb);
  v_replacement := coalesce(v_proposal.payload->'after','null'::jsonb);
  if v_entity_id is null then raise exception 'Proposal entity ID is missing'; end if;
  if v_expected = 'null'::jsonb and v_replacement = 'null'::jsonb then raise exception 'No-op Airlock proposal'; end if;

  if v_table in ('tasks','calendar_events','habits','goals','projects') then
    select * into v_workspace from public.personal_os_workspaces
    where user_id=v_user for update;
    if not found then raise exception 'Workspace not found'; end if;
    v_rows := coalesce(v_workspace.data->'tables'->v_table,'[]'::jsonb);
    if jsonb_typeof(v_rows) <> 'array' then raise exception 'Workspace table is not an array'; end if;
    if v_proposal.kind='link_entity' then
      v_parent_kind := v_proposal.payload->'relationship'->>'parent_kind';
      v_parent_source_id := v_proposal.payload->'relationship'->>'parent_source_id';
      v_parent_table := case when v_parent_kind='ambition' then 'learning_paths' when v_parent_kind='goal' then 'goals' when v_parent_kind='project' then 'projects' else null end;
      if (v_table='projects' and v_parent_kind<>'goal') or (v_table='tasks' and v_parent_kind not in ('goal','project')) or (v_table='goals' and v_parent_kind<>'ambition') or v_parent_table is null or v_parent_source_id is null then
        raise exception 'Invalid Lattice relationship type';
      end if;
      select exists(select 1 from jsonb_array_elements(coalesce(v_workspace.data->'tables'->v_parent_table,'[]'::jsonb)) p(value) where p.value->>'id'=v_parent_source_id) into v_parent_exists;
      if not v_parent_exists then raise exception 'Parent entity no longer exists in this workspace'; end if;
    end if;

    select value, ordinality into v_current, v_index
    from jsonb_array_elements(v_rows) with ordinality
    where value->>'id'=v_entity_id::text;
    v_found := found;
    v_before := case when v_found then v_current else 'null'::jsonb end;
    if v_before is distinct from v_expected then raise exception 'Workspace item changed since proposal; refresh and review again'; end if;

    if v_replacement = 'null'::jsonb then
      if v_found then
        select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into v_rows
        from jsonb_array_elements(v_rows) with ordinality where ordinality <> v_index;
      end if;
    elsif v_found then
      select coalesce(jsonb_agg(case when ordinality=v_index then v_replacement else value end order by ordinality),'[]'::jsonb)
      into v_rows from jsonb_array_elements(v_rows) with ordinality;
    else
      if v_replacement->>'id' is distinct from v_entity_id::text then raise exception 'Proposal entity ID mismatch'; end if;
      v_rows := v_rows || jsonb_build_array(v_replacement);
    end if;

    update public.personal_os_workspaces
    set data=jsonb_set(v_workspace.data,ARRAY['tables',v_table],v_rows,true),
        version=version+1,updated_at=now()
    where user_id=v_user;
    v_after := v_replacement;

  elsif v_table in ('life_items','time_blocks','routine_templates','habit_records','habit_entries') then
    v_before := v_expected;
    v_after := public.airlock_write_relational(v_table,v_user,v_entity_id,v_expected,v_replacement);
  else
    raise exception 'Unsupported Airlock target: %', v_table;
  end if;

  v_undo := jsonb_build_object('table',v_table,'entity_id',v_entity_id,'before',v_before,'after',v_after);
  insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,source_key)
  values(
    v_user,v_proposal.id,
    jsonb_build_object('status','approved','kind',v_proposal.kind,'risk',v_proposal.risk,'diff',v_proposal.diff),
    v_undo,'user','airlock:approve:'||v_proposal.id::text
  )
  returning * into v_ledger;

  update public.proposals set status='approved',decided_at=now(),updated_at=now(),version=version+1
  where id=v_proposal.id and user_id=v_user;
  return v_ledger;
end;
$function$;

create or replace function public.undo_airlock_entry(p_ledger_id uuid)
returns public.ledger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_original public.ledger%rowtype;
  v_workspace public.personal_os_workspaces%rowtype;
  v_table text;
  v_entity_id uuid;
  v_expected jsonb;
  v_replacement jsonb;
  v_rows jsonb;
  v_current jsonb;
  v_index bigint;
  v_found boolean;
  v_ledger public.ledger%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  select * into v_original from public.ledger
  where id=p_ledger_id and user_id=v_user for update;
  if not found then raise exception 'Ledger entry not found'; end if;
  if v_original.result->>'status' <> 'approved' then raise exception 'Only approved entries can be undone'; end if;
  if v_original.undo_payload is null or v_original.undo_payload = '{}'::jsonb then raise exception 'This entry has no undo payload'; end if;
  if exists(select 1 from public.ledger where user_id=v_user and result->>'undo_of'=p_ledger_id::text) then
    raise exception 'This ledger entry has already been undone';
  end if;

  v_table := v_original.undo_payload->>'table';
  v_entity_id := (v_original.undo_payload->>'entity_id')::uuid;
  v_expected := coalesce(v_original.undo_payload->'after','null'::jsonb);
  v_replacement := coalesce(v_original.undo_payload->'before','null'::jsonb);

  if v_table in ('tasks','calendar_events','habits','goals','projects') then
    select * into v_workspace from public.personal_os_workspaces
    where user_id=v_user for update;
    if not found then raise exception 'Workspace not found'; end if;
    v_rows := coalesce(v_workspace.data->'tables'->v_table,'[]'::jsonb);
    if jsonb_typeof(v_rows) <> 'array' then raise exception 'Workspace table is not an array'; end if;

    select value, ordinality into v_current, v_index
    from jsonb_array_elements(v_rows) with ordinality
    where value->>'id'=v_entity_id::text;
    v_found := found;
    if (case when v_found then v_current else 'null'::jsonb end) is distinct from v_expected then
      raise exception 'Cannot undo: the item has changed since approval';
    end if;

    if v_replacement = 'null'::jsonb then
      if v_found then
        select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into v_rows
        from jsonb_array_elements(v_rows) with ordinality where ordinality <> v_index;
      end if;
    elsif v_found then
      select coalesce(jsonb_agg(case when ordinality=v_index then v_replacement else value end order by ordinality),'[]'::jsonb)
      into v_rows from jsonb_array_elements(v_rows) with ordinality;
    else
      v_rows := v_rows || jsonb_build_array(v_replacement);
    end if;

    update public.personal_os_workspaces
    set data=jsonb_set(v_workspace.data,ARRAY['tables',v_table],v_rows,true),
        version=version+1,updated_at=now()
    where user_id=v_user;
  elsif v_table in ('life_items','time_blocks','routine_templates','habit_records','habit_entries') then
    perform public.airlock_write_relational(v_table,v_user,v_entity_id,v_expected,v_replacement);
  else
    raise exception 'Unsupported undo target: %',v_table;
  end if;

  insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,source_key)
  values(
    v_user,v_original.proposal_id,
    jsonb_build_object('status','undone','undo_of',p_ledger_id::text,'kind',v_original.result->>'kind'),
    '{}'::jsonb,'user','airlock:undo:'||p_ledger_id::text
  )
  returning * into v_ledger;
  return v_ledger;
end;
$function$;

create or replace function public.reject_airlock_proposal(p_proposal_id uuid)
returns public.ledger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_proposal public.proposals%rowtype;
  v_ledger public.ledger%rowtype;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  select * into v_proposal from public.proposals
  where id=p_proposal_id and user_id=v_user for update;
  if not found then raise exception 'Proposal not found'; end if;
  if v_proposal.status <> 'pending' then raise exception 'Proposal is no longer pending'; end if;

  insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,source_key)
  values(
    v_user,v_proposal.id,
    jsonb_build_object('status','rejected','kind',v_proposal.kind,'risk',v_proposal.risk,'diff',v_proposal.diff),
    '{}'::jsonb,'user','airlock:reject:'||v_proposal.id::text
  )
  returning * into v_ledger;

  update public.proposals set status='rejected',decided_at=now(),updated_at=now(),version=version+1
  where id=v_proposal.id and user_id=v_user;
  return v_ledger;
end;
$function$;

revoke all on function public.reject_airlock_proposal(uuid) from public, anon;
grant execute on function public.reject_airlock_proposal(uuid) to authenticated;
grant execute on function public.apply_airlock_proposal(uuid) to authenticated;
grant execute on function public.undo_airlock_entry(uuid) to authenticated;
