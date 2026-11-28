const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const migration=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128210000_step_4_graph_kernel.sql'),'utf8');
const gateway=fs.readFileSync(path.join(__dirname,'..','supabase/functions/ai-gateway/index.ts'),'utf8');
const backfill=fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-backfill.sql'),'utf8');

test('kernel schema creates all five owner-scoped tables and forces RLS',()=>{
  for(const table of ['entities','edges','claims','proposals','ledger']){
    assert.match(migration,new RegExp('create table if not exists public\\.'+table,'i'));
    assert.match(migration,new RegExp('alter table public\\.%I force row level security'));
  }
  assert.match(migration,/user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration,/with \(security_invoker = true\)/);
});

test('AI gateway allowlist cannot insert confirmed or known claims and never uses service role',()=>{
  assert.match(gateway,/new Set\(\["suspected","observed","recommended"\]\)/);
  assert.match(gateway,/global:\{headers:\{Authorization:authorization\}\}/);
  assert.doesNotMatch(gateway,/SUPABASE_SERVICE_ROLE_KEY|service_role/i);
});

test('database trigger blocks confirmed claims from service-role and non-owner paths',()=>{
  assert.match(migration,/jwt_role <> 'authenticated'/);
  assert.match(migration,/auth\.uid\(\) <> new\.user_id/);
  assert.match(migration,/current_user = 'service_role'/);
  assert.match(migration,/before insert or update of state, user_id on public\.claims/i);
});

test('as-of function enforces valid-time boundaries and caller ownership',()=>{
  assert.match(migration,/claims_as_of\(p_at timestamptz\)/);
  assert.match(migration,/c\.valid_from <= p_at/);
  assert.match(migration,/c\.valid_to > p_at/);
  assert.match(migration,/c\.user_id = \(select auth\.uid\(\)\)/);
});

test('backfill defaults to dry-run and includes row counts plus rollback batch marker',()=>{
  assert.match(backfill,/\\set dry_run true/);
  assert.match(backfill,/DRY RUN ONLY/);
  assert.match(backfill,/entities_v eligible/);
  assert.match(backfill,/on conflict \(user_id,source_table,source_id\) do nothing/i);
  assert.match(fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-rollback.sql'),'utf8'),/migration_batch_id/);
});

test('Qur’an and faith records are explicitly excluded from the migration projection',()=>{
  assert.match(migration,/Faith and Qur'an tables are deliberately excluded/);
  assert.doesNotMatch(migration,/quran_logs|prayer_logs|faith_logs|tahajjud_logs/);
});
