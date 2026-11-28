const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const migration=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128210000_step_4_graph_kernel.sql'),'utf8');
const gateway=fs.readFileSync(path.join(__dirname,'..','supabase/functions/ai-gateway/index.ts'),'utf8');
const backfill=fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-backfill.sql'),'utf8');

test('kernel tables are owner-scoped, forced through RLS, and projection is invoker-secured',()=>{
 for(const table of ['entities','edges','claims','proposals','ledger']) assert.match(migration,new RegExp('create table if not exists public\\.'+table,'i'));
 assert.match(migration,/force row level security/i);
 assert.match(migration,/user_id = \(select auth\.uid\(\)\)/);
 assert.match(migration,/with \(security_invoker = true\)/);
});
test('AI gateway allowlists only non-confirmed claim states and forwards user JWT, never service role',()=>{
 assert.match(gateway,/new Set\(\["suspected","observed","recommended"\]\)/);
 assert.match(gateway,/global:\{headers:\{Authorization:authorization\}\}/);
 assert.doesNotMatch(gateway,/SUPABASE_SERVICE_ROLE_KEY|service_role/i);
 assert.match(gateway,/rawBody.length>131072/);
 assert.match(gateway,/source:\{kind:"ai_gateway"\}/);
 assert.match(gateway,/proposal_too_large/);
});
test('database trigger rejects confirmed outside owning authenticated client',()=>{
 assert.match(migration,/jwt_role <> 'authenticated'/);
 assert.match(migration,/\(select auth\.uid\(\)\) <> new\.user_id/);
 assert.match(migration,/current_user = 'service_role'/);
 assert.match(migration,/before insert or update of state, user_id on public\.claims/i);
});
test('as-of function enforces bitemporal valid-time bounds and caller ownership',()=>{
 assert.match(migration,/claims_as_of\(p_at timestamptz\)/);
 assert.match(migration,/c\.valid_from <= p_at/);
 assert.match(migration,/c\.valid_to > p_at/);
 assert.match(migration,/c\.user_id = \(select auth\.uid\(\)\)/);
});
test('backfill is dry-run by default, prints counts and is batch-rollbackable',()=>{
 assert.match(backfill,/\\set dry_run true/);
 assert.match(backfill,/DRY RUN ONLY/);
 assert.match(backfill,/entities_v eligible/);
 assert.match(backfill,/on conflict\s*\(user_id,source_table,source_id\) do nothing/i);
 assert.match(fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-rollback.sql'),'utf8'),/migration_batch_id/);
});
test('Qur’an and faith records are excluded from graph projection',()=>{
 assert.match(migration,/Faith and Qur'an tables are deliberately excluded/);
 assert.doesNotMatch(migration,/quran_logs|prayer_logs|faith_logs|tahajjud_logs/);
});
test('staging integration SQL covers service-role guard, as-of boundaries and cross-user RLS',()=>{
 const sql=fs.readFileSync(path.join(__dirname,'..','supabase/tests/step4_kernel.integration.sql'),'utf8');
 assert.match(sql,/set local role service_role/); assert.match(sql,/AI must not confirm/); assert.match(sql,/Direct confirmed insert forbidden/); assert.match(sql,/confirm_claim/);
 assert.match(sql,/claims_as_of/); assert.match(sql,/cross-user claims visible/); assert.match(sql,/cross-user entities visible/); assert.match(sql,/cross-user edges visible/); assert.match(sql,/cross-user proposals visible/); assert.match(sql,/cross-user ledger visible/); assert.match(sql,/rollback/i);
});

test('graph projection includes the existing relational memory and life-item sources',()=>{
 const view=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128212000_step4_existing_source_views.sql'),'utf8');
 for(const source of ['amstreem.memories','amstreem.life_items','amstreem.habits','amstreem.time_blocks','amstreem.routine_templates']) assert.ok(view.includes(source),source);
});
test('Zustand graph store loads owner-scoped view, edges and as-of claims through Supabase',()=>{
 const store=fs.readFileSync(path.join(__dirname,'..','client/src/kernel/graph.store.ts'),'utf8');
 assert.match(store,/create<GraphState>/); assert.match(store,/from\('entities_v'\)/); assert.match(store,/from\('edges'\)/); assert.match(store,/rpc\('claims_as_of'/);
});

test('legacy explicit approvals are promoted only through authenticated client RPC',()=>{
 const rpc=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128213000_step4_legacy_confirmations.sql'),'utf8');
 const store=fs.readFileSync(path.join(__dirname,'..','client/src/kernel/graph.store.ts'),'utf8');
 assert.match(rpc,/security invoker/i); assert.match(rpc,/source='user_confirmed'/);
 assert.match(rpc,/v_role <> 'authenticated'/); assert.match(rpc,/auth\.uid\(\)/);
 assert.match(store,/import_legacy_confirmed_memory_claims/);
});

test('legacy ledger backfill is idempotent by user and source key',()=>{
 const migration=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128214000_step4_ledger_source_key.sql'),'utf8');
 const backfill=fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-backfill.sql'),'utf8');
 assert.match(migration,/unique index.*ledger_user_source_key_uidx/i);
 assert.match(backfill,/on conflict\(user_id,source_key\) do nothing/i);
});

test('ledger backfill conflict target is supported by a non-partial unique index',()=>{
 const migration=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128215000_step4_ledger_source_key_conflict.sql'),'utf8');
 const backfill=fs.readFileSync(path.join(__dirname,'..','supabase/scripts/step4-backfill.sql'),'utf8');
 assert.match(migration,/create unique index.*ledger_user_source_key_uidx on public\.ledger\(user_id,source_key\)/i);
 assert.doesNotMatch(migration,/where source_key is not null/i);
 assert.match(backfill,/on conflict\(user_id,source_key\) do nothing/i);
});

test('confirmed state requires a one-transaction client confirmation capability',()=>{
 const main=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128210000_step_4_graph_kernel.sql'),'utf8');
 const rpc=fs.readFileSync(path.join(__dirname,'..','supabase/migrations/20261128216000_step4_client_confirmation_gate.sql'),'utf8');
 const store=fs.readFileSync(path.join(__dirname,'..','client/src/kernel/graph.store.ts'),'utf8');
 assert.match(main,/current_setting\('app\.claim_confirmation', true\) is distinct from 'on'/);
 assert.match(rpc,/set_config\('app\.claim_confirmation','on',true\)/);
 assert.match(rpc,/set_config\('app\.claim_confirmation','off',true\)/);
 assert.match(rpc,/function public\.confirm_claim/);
 assert.match(store,/rpc\('confirm_claim'/);
});
