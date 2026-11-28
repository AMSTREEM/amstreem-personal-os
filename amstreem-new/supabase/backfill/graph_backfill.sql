-- Dry-run first. Set dry_run=false only after reviewing the printed counts and backup.
do $$
declare
 dry_run boolean := true;
 v_entities bigint;
 v_parent_edges bigint;
 v_memory_edges bigint;
 v_current_claims bigint;
 v_revision_claims bigint;
begin
 select count(*) into v_entities from amstreem.entities_v;
 select count(*) into v_parent_edges from amstreem.life_items where parent_id is not null;
 select count(*) into v_memory_edges from amstreem.memory_links;
 select count(*) into v_current_claims from amstreem.memories;
 select count(*) into v_revision_claims from amstreem.memory_revisions;
 raise notice 'GRAPH BACKFILL DRY RUN: entities %, parent edges %, memory edges %, current claims %, revision claims %',
  v_entities,v_parent_edges,v_memory_edges,v_current_claims,v_revision_claims;
 if dry_run then
  raise notice 'No rows written. Change dry_run to false only after verifying counts and RLS.';
 else
  insert into amstreem.entities(id,user_id,kind,title,body,created_at)
  select id,user_id,kind,title,body||jsonb_build_object('legacy_backfill',true),created_at
  from amstreem.entities_v on conflict(id) do nothing;

  insert into amstreem.edges(user_id,src,dst,type,weight)
  select user_id,parent_id,id,'serves',1
  from amstreem.life_items where parent_id is not null
  on conflict(user_id,src,dst,type) do nothing;

  insert into amstreem.edges(user_id,src,dst,type,weight)
  select user_id,memory_id,life_item_id,'relates',1
  from amstreem.memory_links
  on conflict(user_id,src,dst,type) do nothing;

  insert into amstreem.claims(id,user_id,entity_id,text,state,source,valid_from,recorded_at,valid_to,superseded_by)
  select md5(m.user_id::text||':current:'||m.id::text)::uuid,m.user_id,m.id,m.content,'known',
    jsonb_build_object('legacy_backfill',true,'kind','memory','legacy_id',m.id,'source',m.source),
    coalesce((select max(r.changed_at) from amstreem.memory_revisions r where r.memory_id=m.id),m.created_at),m.updated_at,null,null
  from amstreem.memories m
  on conflict(id) do nothing;

  with ordered as (
    select r.*,lag(r.changed_at) over(partition by r.memory_id order by r.changed_at,r.id) as previous_at,
      lead(r.id) over(partition by r.memory_id order by r.changed_at,r.id) as next_id,
      m.user_id,m.created_at
    from amstreem.memory_revisions r join amstreem.memories m on m.id=r.memory_id
  )
  insert into amstreem.claims(id,user_id,entity_id,text,state,source,valid_from,recorded_at,valid_to,superseded_by)
  select md5(o.user_id::text||':revision:'||o.id::text)::uuid,o.user_id,o.memory_id,o.content,'known',
    jsonb_build_object('legacy_backfill',true,'kind','memory_revision','legacy_id',o.id),
    coalesce(o.previous_at,o.created_at),o.changed_at,o.changed_at,
    case when o.next_id is not null then md5(o.user_id::text||':revision:'||o.next_id::text)::uuid
      else md5(o.user_id::text||':current:'||o.memory_id::text)::uuid end
  from ordered o
  on conflict(id) do nothing;
  raise notice 'Backfill complete. Verify counts, RLS isolation, and claims_as_of before cutover.';
 end if;
end $$;
