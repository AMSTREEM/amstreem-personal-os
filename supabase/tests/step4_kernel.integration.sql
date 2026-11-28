-- Staging integration test. Requires two Auth users and existing legacy memories.
-- Every inserted row and confirmation is rolled back at the end.
begin;
do $$
declare
  ua uuid; ub uuid;
  c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); cb uuid:=gen_random_uuid();
  e1 uuid:=gen_random_uuid(); e2 uuid:=gen_random_uuid(); p1 uuid:=gen_random_uuid(); ve uuid:=gen_random_uuid();
begin
  select user_id into ua from amstreem.memories order by created_at limit 1;
  select id into ub from auth.users where id<>ua order by created_at limit 1;
  if ua is null or ub is null then raise exception 'Requires a memory owner and a second Auth user'; end if;
  perform set_config('step4.test_user_a',ua::text,true);
  perform set_config('step4.test_user_b',ub::text,true);
  perform set_config('step4.test_claim_1',c1::text,true);
  perform set_config('step4.test_claim_2',c2::text,true);
  perform set_config('step4.test_view_entity_b',ve::text,true);

  insert into amstreem.life_items(id,user_id,kind,title) values(ve,ub,'goal','Private graph view row');
  insert into public.entities(id,user_id,kind,title) values(e1,ub,'goal','Private graph goal'),(e2,ub,'task','Private graph task');
  insert into public.edges(user_id,src,dst,type) values(ub,e1,e2,'serves');
  insert into public.proposals(id,user_id,kind,payload) values(p1,ub,'private_test','{}'::jsonb);
  insert into public.ledger(user_id,proposal_id,result,actor) values(ub,p1,'{}'::jsonb,'import');
  insert into public.claims(id,user_id,text,state,valid_from,valid_to,recorded_at) values
    (c1,ua,'Step 4 as-of old value','known','2025-01-01T00:00:00Z','2025-02-01T00:00:00Z','2025-01-01T00:00:00Z'),
    (c2,ua,'Step 4 as-of new value','observed','2025-02-01T00:00:00Z',null,'2025-02-01T00:00:00Z'),
    (cb,ub,'Private claim row','known','2025-01-01T00:00:00Z',null,now());
  perform set_config('request.jwt.claim.sub',ua::text,true);
  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','service_role')::text,true);
end $$;

set local role service_role;
do $$ begin
  begin
    insert into public.claims(user_id,text,state,valid_from)
    values(current_setting('step4.test_user_a')::uuid,'AI must not confirm','confirmed',now());
    raise exception 'FAIL: service role inserted confirmed';
  exception when sqlstate '42501' then null; end;
  begin
    perform public.import_legacy_confirmed_memory_claims();
    raise exception 'FAIL: service role ran client-only legacy confirmation';
  exception when sqlstate '42501' then null; end;
end $$;

reset role;
select set_config('request.jwt.claim.sub',current_setting('step4.test_user_a'),true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('step4.test_user_a'),'role','authenticated')::text,true);
set local role authenticated;
do $$ declare n integer; expected_confirmations integer;
begin
  select count(*) into n from public.claims_as_of('2025-01-15T00:00:00Z');
  if n<>1 or not exists(select 1 from public.claims_as_of('2025-01-15T00:00:00Z') where text='Step 4 as-of old value') then raise exception 'FAIL: old as-of state'; end if;
  select count(*) into n from public.claims_as_of('2025-02-01T00:00:00Z');
  if n<>1 or not exists(select 1 from public.claims_as_of('2025-02-01T00:00:00Z') where text='Step 4 as-of new value') then raise exception 'FAIL: new as-of boundary'; end if;

  begin
    insert into public.claims(user_id,text,state,valid_from)
    values(current_setting('step4.test_user_a')::uuid,'Direct confirmed insert forbidden','confirmed',now());
    raise exception 'FAIL: direct authenticated insert set confirmed';
  exception when sqlstate '42501' then null; end;

  perform public.confirm_claim(current_setting('step4.test_claim_2')::uuid);
  if not exists(select 1 from public.claims where id=current_setting('step4.test_claim_2')::uuid and state='confirmed') then
    raise exception 'FAIL: client confirmation RPC failed';
  end if;

  select count(*) into expected_confirmations from amstreem.memories
    where user_id=current_setting('step4.test_user_a')::uuid and source='user_confirmed';
  select public.import_legacy_confirmed_memory_claims() into n;
  if n<>expected_confirmations then raise exception 'FAIL: legacy approvals not preserved'; end if;
  if (select count(*) from public.claims where user_id=current_setting('step4.test_user_a')::uuid and source_table='amstreem.memories' and state='confirmed')<>expected_confirmations then
    raise exception 'FAIL: legacy confirmed claims missing';
  end if;

  select count(*) into n from public.claims where user_id=current_setting('step4.test_user_b')::uuid;
  if n<>0 then raise exception 'FAIL: cross-user claims visible'; end if;
  select count(*) into n from public.entities where user_id=current_setting('step4.test_user_b')::uuid;
  if n<>0 then raise exception 'FAIL: cross-user entities visible'; end if;
  select count(*) into n from public.edges where user_id=current_setting('step4.test_user_b')::uuid;
  if n<>0 then raise exception 'FAIL: cross-user edges visible'; end if;
  select count(*) into n from public.proposals where user_id=current_setting('step4.test_user_b')::uuid;
  if n<>0 then raise exception 'FAIL: cross-user proposals visible'; end if;
  select count(*) into n from public.ledger where user_id=current_setting('step4.test_user_b')::uuid;
  if n<>0 then raise exception 'FAIL: cross-user ledger visible'; end if;
  select count(*) into n from public.entities_v where source_table='amstreem.life_items' and source_id=current_setting('step4.test_view_entity_b');
  if n<>0 then raise exception 'FAIL: security-invoker view exposed another user row'; end if;
end $$;
reset role;
rollback;
select 'PASS: AI guard, explicit client confirmation, legacy approvals, as-of history and tenant isolation' as step4_kernel_integration;
