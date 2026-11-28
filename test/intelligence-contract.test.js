import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('Intelligence route, mock Edge Function, context states and decision recording are wired',async()=>{
 const [app,page,mock,migration,model]=await Promise.all([
  readFile(new URL('../client/src/App.tsx',import.meta.url),'utf8'),
  readFile(new URL('../client/src/modules/intelligence/IntelligencePage.tsx',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/intelligence-mock/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../supabase/migrations/20261128260000_step_12_intelligence_threads.sql',import.meta.url),'utf8'),\n  readFile(new URL('../client/src/modules/intelligence/thread-model.mjs',import.meta.url),'utf8')
 ]);
 assert.match(app,/path="intelligence" element={<IntelligencePage \/>/);
 assert.match(page,/functions\.invoke\('intelligence-mock'/);
 for(const state of ['confirmed','known','observed','suspected','recommended']){assert.ok(mock.includes(`state:"${state}"`));assert.ok(page.includes('Context Used'));}
 assert.match(page,/review_after/);assert.match(model,/state:'confirmed'/);
 assert.match(migration,/on delete restrict/);assert.match(migration,/with check\(\(select auth.uid\(\)\)=user_id\)/);
 assert.match(page,/40/);
});
