-- Roll back only rows written by the Step 4 backfill batch.
-- Replace the batch id only if you deliberately ran the backfill with another id.
begin;
delete from public.ledger where migration_batch_id='4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004';
delete from public.proposals where migration_batch_id='4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004';
delete from public.claims where migration_batch_id='4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004';
delete from public.edges where migration_batch_id='4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004';
delete from public.entities where migration_batch_id='4a1c4c2a-4f7a-4e75-9b8f-4e7e6e2a0004';
commit;
