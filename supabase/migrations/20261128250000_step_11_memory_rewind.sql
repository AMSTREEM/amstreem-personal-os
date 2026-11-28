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
