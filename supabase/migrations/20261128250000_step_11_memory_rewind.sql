-- Step 11: bitemporal rewind must reflect both when a claim was valid and
-- when Amstreem had learned it. The existing RPC remains the single as-of API.
create index if not exists claims_user_recorded_valid_idx
  on public.claims(user_id, recorded_at, valid_from)
  where deleted_at is null;

create or replace function public.claims_as_of(p_at timestamptz)
returns setof public.claims
language sql
stable
security invoker
set search_path = ''
as $$
  select c.*
  from public.claims c
  where c.user_id = (select auth.uid())
    and c.valid_from <= p_at
    and (c.valid_to is null or c.valid_to > p_at)
    and c.recorded_at <= p_at
    and c.deleted_at is null
  order by c.valid_from, c.recorded_at;
$$;
revoke all on function public.claims_as_of(timestamptz) from public, anon;
grant execute on function public.claims_as_of(timestamptz) to authenticated;

-- Confirmation is a new knowledge-time version, not an in-place rewrite.
-- That lets a rewind show the earlier unconfirmed belief before this timestamp.
create or replace function public.confirm_claim(p_claim_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text := coalesce(nullif(current_setting('request.jwt.claim.role',true),''),
    nullif(current_setting('request.jwt.claims',true)::jsonb->>'role',''));
  v_old public.claims%rowtype;
  v_new_id uuid := gen_random_uuid();
  v_now timestamptz := now();
begin
  if v_user_id is null or v_role <> 'authenticated' or current_user='service_role' then
    raise exception 'claim confirmation requires the owning authenticated client' using errcode='42501';
  end if;
  select * into v_old from public.claims
    where id=p_claim_id and user_id=v_user_id and deleted_at is null for update;
  if not found then raise exception 'claim not found' using errcode='P0002'; end if;
  if v_old.state='confirmed' then return; end if;

  perform set_config('app.claim_confirmation','on',true);
  insert into public.claims(
    id,user_id,entity_id,text,state,source,confidence,
    valid_from,valid_to,recorded_at,review_after
  ) values (
    v_new_id,v_old.user_id,v_old.entity_id,v_old.text,'confirmed',
    v_old.source || jsonb_build_object('confirmed_from',v_old.id::text),
    v_old.confidence,v_old.valid_from,null,v_now,v_old.review_after
  );
  update public.claims set valid_to=v_now,superseded_by=v_new_id,
    updated_at=v_now,version=version+1
    where id=v_old.id and user_id=v_user_id;
  perform set_config('app.claim_confirmation','off',true);
end;
$$;
revoke all on function public.confirm_claim(uuid) from public,anon;
grant execute on function public.confirm_claim(uuid) to authenticated;
