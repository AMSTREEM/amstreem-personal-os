-- Enforce the blueprint's "client confirmation call" literally.
create or replace function public.guard_confirmed_claims()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare jwt_role text;
begin
  if new.state <> 'confirmed' then return new; end if;
  jwt_role := coalesce(
    nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true)::jsonb->>'role','')
  );
  if jwt_role <> 'authenticated'
     or (select auth.uid()) is null
     or (select auth.uid()) <> new.user_id
     or current_user = 'service_role'
     or current_setting('app.claim_confirmation',true) is distinct from 'on' then
    raise exception 'confirmed claims require the owning client confirmation call'
      using errcode='42501';
  end if;
  return new;
end;
$$;

-- Legacy approvals are restored only while executing as the owning authenticated user.
create or replace function public.import_legacy_confirmed_memory_claims()
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true)::jsonb->>'role',''));
  m record; v_entity_id uuid; v_count integer:=0;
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
