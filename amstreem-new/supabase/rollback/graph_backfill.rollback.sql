-- Roll back only rows marked by the graph_backfill script.
delete from amstreem.claims where source->>'legacy_backfill'='true';
delete from amstreem.edges e
where exists(select 1 from amstreem.life_items i where i.parent_id=e.src and i.id=e.dst and e.user_id=i.user_id and e.type='serves')
   or exists(select 1 from amstreem.memory_links l where l.memory_id=e.src and l.life_item_id=e.dst and l.user_id=e.user_id and e.type='relates');
delete from amstreem.entities where body->>'legacy_backfill'='true';
