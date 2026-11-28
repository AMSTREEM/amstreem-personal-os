import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('Step 13 keeps habits as an eight-week rhythm and removes streak counters',async()=>{
 const [page,rituals,app,shell,server]=await Promise.all([
  readFile(new URL('../client/src/modules/habits/HabitsInsightsPage.tsx',import.meta.url),'utf8'),
  readFile(new URL('../client/src/pages/RitualsPage.tsx',import.meta.url),'utf8'),
  readFile(new URL('../client/src/App.tsx',import.meta.url),'utf8'),
  readFile(new URL('../client/src/components/V2Shell.tsx',import.meta.url),'utf8'),
  readFile(new URL('../server.js',import.meta.url),'utf8')
 ]);
 assert.match(page,/length:56|Array\.from\(\{length:56\}/);
 assert.match(page,/a\*\.94/);
 assert.match(page,/dataDays<7/);
 assert.match(page,/Observed/);
 assert.match(page,/Why\?/);
 assert.match(page,/\/v2\/intelligence\?why=/);
 assert.match(page,/SEISMOGRAPH/);assert.match(page,/CONTRADICTION MAP/);assert.match(page,/NEGLECT RADAR/);
 assert.doesNotMatch(rituals,/day streak|streaks off|streak\?\?/i);
 assert.match(app,/path="insights" element={<ObservedInsightsPage \/>/);
 assert.match(shell,/dataDays>=7/);
 assert.match(server,/app\.get\('\/api\/insights\/rhythm'/);
});
