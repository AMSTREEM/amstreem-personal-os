-- Run against staging with at least two existing Auth users. All test rows are rolled back.
begin;
do $$ declare ua uuid; ub uuid; c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); e1 uuid:=gen_random_uuid(); e2 uuid:=gen_random_uuid(); p1 uuid:=gen_random_uuid(); view_entity uuid:=gen_random_uuid();
begin
 select id into ua from auth.users order by created_at limit 1;
 select id into ub from auth.users where id<>ua order by created_at limit 1;
 if ua is null or ub is null then raise exception 'Requires two Auth users'; end if;
 perform set_config('step4.test_user_a',ua::text,true); perform set_config('step4.test_user_b',ub::text,true);
 insert into public.claims(id,user_id,text,state,valid_from,valid_to,recorded_at) values
 (c1,ua,'Step 4 as-of old value','known','2025-01-01T00:00:00Z','2025-02-01T00:00:00Z','2025-01-01T00:00:00Z'),
 (c2,ua,'Step 4 as-of new value','observed','2025-02-01T00:00:00Z',null,'2025-02-01T00:00:00Z'),
 (gen_random_uuid(),ub,'Private row for isolation test','known','2025-01-01T00:00:00Z',null,now());
 perform set_config('request.jwt.claim.sub',ua::text,true);
 perform set_config('request.jwt.claim.role','service_role',true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','service_role')::text,true);
end $$;
set local role service_role;
do $$ begin
 begin
  insert into public.claims(user_id,text,state,valid_from) values(current_setting('step4.test_user_a')::uuid,'AI must not confirm','confirmed',now());
  raise exception 'FAIL: service role inserted confirmed';
 exception when sqlstate '42501' then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('step4.test_user_a'),true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('step4.test_user_a'),'role','authenticated')::text,true);
set local role authenticated;
do $$ declare n integer;
begin
 select count(*) into n from public.claims_as_of('2025-01-15T00:00:00Z');
 if n<>1 or not exists(select 1 from public.claims_as_of('2025-01-15T00:00:00Z') where text='Step 4 as-of old value') then raise exception 'FAIL: old as-of state'; end if;
 select count(*) into n from public.claims_as_of('2025-02-01T00:00:00Z');
 if n<>1 or not exists(select 1 from public.claims_as_of('2025-02-01T00:00:00Z') where text='Step 4 as-of new value') then raise exception 'FAIL: new as-of boundary'; end if;
 select count(*) into n from public.claims where user_id=current_setting('step4.test_user_b')::uuid;
 if n<>0 then raise exception 'FAIL: cross-user row visible'; end if;
end $$;
reset role;
rollback;
select 'PASS' as step4_kernel_integration;
