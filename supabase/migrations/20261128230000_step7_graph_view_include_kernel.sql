-- Step 7: include graph-kernel rows in the compatibility view.
-- Preserve the original legacy mapping under a second view; keep entities_v stable for clients.
begin;

alter view public.entities_v rename to entities_legacy_v;

create view public.entities_v
with (security_invoker = true)
as
select
  id, user_id, kind, title, body, source_table, source_id, created_at, archived_at
from public.entities_legacy_v
union all
select
  e.id, e.user_id, e.kind, e.title, e.body, e.source_table, e.source_id,
  e.created_at, e.archived_at
from public.entities e
where not exists (
  select 1
  from public.entities_legacy_v legacy
  where legacy.id = e.id
);

grant select on public.entities_legacy_v to authenticated;
grant select on public.entities_v to authenticated;

commit;
