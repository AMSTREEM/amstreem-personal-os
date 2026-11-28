alter table public.ledger add column if not exists source_key text;
create unique index if not exists ledger_user_source_key_uidx
  on public.ledger(user_id,source_key) where source_key is not null;
