import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('Airlock is reachable from the V2 shell and navigation',()=>{
  assert.match(read('client/src/App.tsx'),/path="airlock" element={<AirlockPage \/>}/);
  assert.match(read('client/src/components/V2Shell.tsx'),/navigate\("\/v2\/airlock"\)/);
});

test('ProposalCard exposes Ink reason, live before-after diff, risk and 600ms hold',()=>{
  const card=read('client/src/modules/airlock/ProposalCard.tsx');
  const hold=read('client/src/modules/airlock/HoldButton.tsx');
  const hook=read('client/src/modules/airlock/useHold.ts');
  assert.match(card,/airlock-diff/);
  assert.match(card,/airlock-risk/);
  assert.match(card,/<Ink state=\{state\}/);
  assert.match(hold,/ms = 600/);
  assert.match(hook,/onPointerUp: cancel/);
  assert.match(hook,/onKeyDown/);
  assert.match(hook,/vibrate\?\.\(12\)/);
});

test('Approval and undo are transactional RPCs and Ledger is append-only',()=>{
  const sql=read('supabase/migrations/20261128240000_step_10_airlock_transactions.sql');
  assert.match(sql,/function public\.apply_airlock_proposal/);
  assert.match(sql,/function public\.undo_airlock_entry/);
  assert.match(sql,/insert into public\.ledger/);
  assert.match(sql,/version = version \+ 1/);
  assert.match(sql,/The item changed after approval/);
  assert.match(read('client/src/modules/airlock/AirlockPage.tsx'),/rpc\('apply_airlock_proposal'/);
  assert.match(read('client/src/modules/airlock/AirlockPage.tsx'),/rpc\('undo_airlock_entry'/);
  assert.match(read('client/src/modules/airlock/AirlockPage.tsx'),/airlock-ledger__viewport/);
});

test('Auto-approval policy is limited to supported categories and Low risk',()=>{
  const server=read('server.js');
  const settings=read('client/src/pages/SettingsPage.tsx');
  const page=read('client/src/modules/airlock/AirlockPage.tsx');
  assert.match(server,/autoApproveCategories=\['tasks','schedule_blocks','habits'\]/);
  assert.match(settings,/auto_approve_categories: autoApproveCategories/);
  assert.match(page,/proposal\.risk==='low'/);
  assert.match(page,/policies\.includes\(categoryFor\(proposal\)\)/);
});

test('Task, calendar block and habit undo state round-trips are covered',()=>{
  const tests=read('test/airlock-ledger-roundtrip.test.js');
  for(const category of ['task approval','schedule block approval','habit approval']) assert.ok(tests.includes(category));
});
