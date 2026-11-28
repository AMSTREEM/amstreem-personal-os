-- Step 10: atomic proposal approval and compensating undo.
-- Workspace rows remain JSON snapshots; approval updates that snapshot and appends
-- its immutable ledger row in one Postgres transaction.
create or replace function public.apply_airlock_proposal(p_proposal_id uuid)
returns public.ledger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_proposal public.proposals%rowtype;
  v_workspace jsonb;
  v_tables jsonb;
  v_rows jsonb;
  v_expected_before jsonb;
  v_before jsonb;
  v_after jsonb;
  v_table text;
  v_id text;
  v_found boolean := false;
  v_next jsonb;
  v_entry public.ledger%rowtype;
  v_undo jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_proposal from public.proposals
    where id = p_proposal_id and user_id = v_user for update;
  if not found or v_proposal.status <> 'pending' then
    raise exception 'Proposal is unavailable or already decided';
  end if;

  v_table := v_proposal.payload ->> 'table';
  v_id := v_proposal.payload ->> 'entity_id';
  v_expected_before := coalesce(v_proposal.payload -> 'before','null'::jsonb);
  v_after := coalesce(v_proposal.payload -> 'after','null'::jsonb);
  if v_table is not null then
    if v_table not in ('tasks','calendar_events','habits') or v_id is null
      or not (v_proposal.payload ? 'before') or not (v_proposal.payload ? 'after') then
      raise exception 'Unsupported or incomplete Airlock target';
    end if;
    if v_expected_before <> 'null'::jsonb and v_expected_before ->> 'id' <> v_id then
      raise exception 'Proposal before-state identifier does not match target';
    end if;
    if v_after <> 'null'::jsonb and v_after ->> 'id' <> v_id then
      raise exception 'Proposal after-state identifier does not match target';
    end if;
    select data into v_workspace from public.personal_os_workspaces
      where user_id = v_user for update;
    if v_workspace is null then raise exception 'Workspace not found'; end if;
    v_tables := coalesce(v_workspace -> 'tables','{}'::jsonb);
    v_rows := coalesce(v_tables -> v_table,'[]'::jsonb);
    if jsonb_typeof(v_rows) <> 'array' then raise exception 'Workspace table is malformed'; end if;

    select value into v_before from jsonb_array_elements(v_rows)
      where value ->> 'id' = v_id limit 1;
    v_found := found;
    if v_found and (v_expected_before = 'null'::jsonb or v_expected_before <> v_before) then
      raise exception 'The item changed after this proposal was created';
    end if;
    if not v_found and v_expected_before <> 'null'::jsonb then
      raise exception 'The item no longer exists';
    end if;

    select coalesce(jsonb_agg(
      case when value ->> 'id' = v_id then nullif(v_after,'null'::jsonb) else value end
      order by ord
    ) filter (where value ->> 'id' <> v_id or v_after <> 'null'::jsonb),'[]'::jsonb)
    into v_next
    from jsonb_array_elements(v_rows) with ordinality as rows(value,ord);

    if not v_found and v_after is not null and v_after <> 'null'::jsonb then
      v_next := v_next || jsonb_build_array(v_after);
    end if;

    update public.personal_os_workspaces
      set data = jsonb_set(v_workspace,'{tables}',jsonb_set(v_tables,array[v_table],v_next,true),true), version = version + 1
      where user_id = v_user;
  end if;
  v_undo := case when v_table is null then '{}'::jsonb else jsonb_build_object('table',v_table,'entity_id',v_id,'before',coalesce(v_before,'null'::jsonb),'after',v_after) end;

  insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,source_key)
  values(v_user,v_proposal.id,
    jsonb_build_object('status','approved','kind',v_proposal.kind,'diff',v_proposal.diff),
    v_undo,'user','airlock:approve:' || v_proposal.id::text)
  returning * into v_entry;

  update public.proposals set status='approved',decided_at=now(),updated_at=now(),version=version+1
    where id=v_proposal.id and user_id=v_user;
  return v_entry;
end;
$$;

create or replace function public.undo_airlock_entry(p_ledger_id uuid)
returns public.ledger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_original public.ledger%rowtype;
  v_workspace jsonb;
  v_tables jsonb;
  v_rows jsonb;
  v_current jsonb;
  v_restore jsonb;
  v_next jsonb;
  v_table text;
  v_id text;
  v_found boolean := false;
  v_entry public.ledger%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_original from public.ledger
    where id=p_ledger_id and user_id=v_user for update;
  if not found then raise exception 'Ledger entry not found'; end if;
  if v_original.undo_payload = '{}'::jsonb then raise exception 'This historical entry cannot be undone'; end if;
  if exists(select 1 from public.ledger l where l.user_id=v_user and l.result ->> 'undo_of'=p_ledger_id::text) then
    raise exception 'This entry has already been undone';
  end if;

  v_table := v_original.undo_payload ->> 'table';
  v_id := v_original.undo_payload ->> 'entity_id';
  v_current := v_original.undo_payload -> 'after';
  v_restore := v_original.undo_payload -> 'before';

  if v_table is not null then
    select data into v_workspace from public.personal_os_workspaces
      where user_id=v_user for update;
    if v_workspace is null then raise exception 'Workspace not found'; end if;
    v_tables := coalesce(v_workspace -> 'tables','{}'::jsonb);
    v_rows := coalesce(v_tables -> v_table,'[]'::jsonb);
    select value into v_current from jsonb_array_elements(v_rows)
      where value ->> 'id'=v_id limit 1;
    v_found := found;
    if (v_found and (v_original.undo_payload -> 'after' = 'null'::jsonb or v_current <> v_original.undo_payload -> 'after'))
      or (not v_found and v_original.undo_payload -> 'after' <> 'null'::jsonb) then
      raise exception 'The item changed after approval; refusing to overwrite newer work';
    end if;
    if v_restore is null or v_restore = 'null'::jsonb then
      select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into v_next
      from jsonb_array_elements(v_rows) with ordinality as rows(value,ord)
      where value ->> 'id' is distinct from v_id;
    elsif v_found then
      select coalesce(jsonb_agg(case when value ->> 'id'=v_id then v_restore else value end order by ord),'[]'::jsonb)
      into v_next from jsonb_array_elements(v_rows) with ordinality as rows(value,ord);
    else
      v_next := v_rows || jsonb_build_array(v_restore);
    end if;
    update public.personal_os_workspaces
      set data=jsonb_set(v_workspace,'{tables}',jsonb_set(v_tables,array[v_table],v_next,true),true), version=version+1
      where user_id=v_user;
  end if;

  insert into public.ledger(user_id,proposal_id,result,undo_payload,actor,source_key)
  values(v_user,v_original.proposal_id,
    jsonb_build_object('status','undone','undo_of',p_ledger_id::text),
    '{}'::jsonb,'user','airlock:undo:' || p_ledger_id::text)
  returning * into v_entry;
  return v_entry;
end;
$$;

revoke all on function public.apply_airlock_proposal(uuid) from public,anon;
revoke all on function public.undo_airlock_entry(uuid) from public,anon;
grant execute on function public.apply_airlock_proposal(uuid) to authenticated;
grant execute on function public.undo_airlock_entry(uuid) to authenticated;

-- A proposal cannot be marked approved/rejected unless its immutable decision row
-- already exists in the same transaction.
create or replace function public.require_airlock_decision_ledger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if new.status = old.status then return new; end if;
  if new.status not in ('approved','rejected') then return new; end if;
  v_key := case new.status when 'approved' then 'airlock:approve:' else 'airlock:reject:' end || new.id::text;
  if not exists (
    select 1 from public.ledger l
    where l.user_id = new.user_id and l.proposal_id = new.id and l.source_key = v_key
  ) then
    raise exception 'Airlock decisions require a Ledger entry first' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists proposals_require_ledger_decision on public.proposals;
create trigger proposals_require_ledger_decision
before update of status on public.proposals
for each row execute function public.require_airlock_decision_ledger();
revoke all on function public.require_airlock_decision_ledger() from public,anon,authenticated,service_role;
