
-- A confirmed state can only be written through an authenticated user confirmation RPC.
create or replace function public.confirm_claim(p_claim_id uuid)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true)::jsonb->>'role',''));
  v_state text;
begin
  if v_user_id is null or v_role <> 'authenticated' or current_user='service_role' then
    raise exception 'claim confirmation requires the owning authenticated client' using errcode='42501';
  end if;
  select c.state into v_state from public.claims c where c.id=p_claim_id and c.user_id=v_user_id;
  if not found then raise exception 'claim not found' using errcode='P0002'; end if;
  if v_state <> 'confirmed' then
    perform set_config('app.claim_confirmation','on',true);
    update public.claims set state='confirmed',updated_at=now(),version=version+1
    where id=p_claim_id and user_id=v_user_id;
    perform set_config('app.claim_confirmation','off',true);
  end if;
end;
$$;
revoke all on function public.confirm_claim(uuid) from public,anon;
grant execute on function public.confirm_claim(uuid) to authenticated;

create or replace function public.import_legacy_confirmed_memory_claims()
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true)::jsonb->>'role',''));
  m record;
  v_entity_id uuid;
  v_count integer := 0;
begin
  if v_user_id is null or v_role <> 'authenticated' or current_user='service_role' then
    raise exception 'legacy confirmation import requires the owning authenticated client' using errcode='42501';
  end if;
  perform set_config('app.claim_confirmation','on',true);
  for m in select id,content,memory_type,created_at from amstreem.memories
    where user_id=v_user_id and source='user_confirmed'
  loop
    select e.id into v_entity_id from public.entities e
      where e.user_id=v_user_id and e.source_table='amstreem.memories' and e.source_id=m.id::text limit 1;
    insert into public.claims(id,user_id,entity_id,text,state,source,valid_from,recorded_at,source_table,source_id)
    values(md5(v_user_id::text||':amstreem.memories:'||m.id::text||':current')::uuid,v_user_id,v_entity_id,
      left(m.content,4000),'confirmed',
      jsonb_build_object('kind','legacy_user_confirmed_memory','source_table','amstreem.memories','source_id',m.id,'memory_type',m.memory_type),
      m.created_at,now(),'amstreem.memories',m.id::text||':current')
    on conflict(user_id,source_table,source_id) do update
      set state='confirmed',entity_id=coalesce(public.claims.entity_id,excluded.entity_id),
          source=excluded.source,updated_at=now(),version=public.claims.version+1
      where public.claims.state <> 'confirmed';
    if found then v_count:=v_count+1; end if;
  end loop;
  perform set_config('app.claim_confirmation','off',true);
  return v_count;
end;
$$;
revoke all on function public.import_legacy_confirmed_memory_claims() from public,anon;
grant execute on function public.import_legacy_confirmed_memory_claims() to authenticated;
