-- Step 4: cover composite foreign keys for efficient deletes and joins.
create index if not exists claims_user_superseded_idx
  on public.claims(user_id,superseded_by) where superseded_by is not null;
create index if not exists proposals_user_reason_claim_idx
  on public.proposals(user_id,reason_claim_id) where reason_claim_id is not null;
