import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('My World route, bitemporal RPC, scrubber, diff and decay action are wired',async()=>{
 const [app,page,migration]=await Promise.all([
  readFile(new URL('../client/src/App.tsx',import.meta.url),'utf8'),
  readFile(new URL('../client/src/modules/my-world/MyWorldPage.tsx',import.meta.url),'utf8'),
  readFile(new URL('../supabase/migrations/20261128250000_step_11_memory_rewind.sql',import.meta.url),'utf8')
 ]);
 assert.match(app,/path="my-world" element={<MyWorldPage \/>/);
 assert.match(page,/rpc\('claims_as_of'/);
 assert.match(page,/ArrowLeft/); assert.match(page,/ArrowRight/);
 assert.match(page,/Diff mode/); assert.match(page,/Still true\?/);
 assert.match(page,/review_after/);
 assert.match(migration,/recorded_at <= p_at/);
 assert.match(migration,/claims_user_recorded_valid_idx/);
});
