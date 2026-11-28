import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { claimsAt, diffClaims, getMemoryChanges, buildDensityTicks } from '../client/src/modules/my-world/history.mjs';

const claim=(id,overrides={})=>({
 id,user_id:'user',entity_id:null,text:id,state:'known',source:{kind:'test'},confidence:null,
 valid_from:'2025-01-01T00:00:00.000Z',valid_to:null,recorded_at:'2025-01-01T00:00:00.000Z',
 review_after:null,superseded_by:null,...overrides
});

test('as-of includes valid facts only after they were recorded',()=>{
 const rows=[
  claim('current'),
  claim('future-valid',{valid_from:'2026-01-01T00:00:00.000Z',recorded_at:'2025-01-01T00:00:00.000Z'}),
  claim('learned-later',{valid_from:'2025-01-01T00:00:00.000Z',recorded_at:'2025-08-01T00:00:00.000Z'}),
  claim('expired',{valid_to:'2025-03-01T00:00:00.000Z'})
 ];
 assert.deepEqual(claimsAt(rows,'2025-06-01T00:00:00.000Z').map(x=>x.id),['current','future-valid']);
});

test('diff separates additions and superseded memories',()=>{
 const old=claim('old',{valid_to:'2025-02-01T00:00:00.000Z',superseded_by:'new'});
 const next=claim('new',{valid_from:'2025-02-01T00:00:00.000Z'});
 const result=diffClaims([old],[next]);
 assert.deepEqual(result.added.map(x=>x.id),['new']);
 assert.deepEqual(result.removed.map(x=>x.id),['old']);
});

test('scrubber ticks are ordered and encode memory density',()=>{
 const rows=[claim('a'),claim('b',{recorded_at:'2025-01-01T00:00:00.000Z'}),claim('c',{valid_from:'2025-02-01T00:00:00.000Z',recorded_at:'2025-02-01T00:00:00.000Z'})];
 const dates=getMemoryChanges(rows,new Date('2025-03-01T00:00:00.000Z'));
 assert.deepEqual(dates,[ '2025-01-01T00:00:00.000Z','2025-02-01T00:00:00.000Z','2025-03-01T00:00:00.000Z' ]);
 const ticks=buildDensityTicks(rows,dates);
 assert.ok(ticks[0].height>=ticks[2].height);
});

test('cached two-year scrubbing computes an as-of snapshot under 150ms',()=>{
 const rows=Array.from({length:12000},(_,i)=>{
  const day=1+(i%27),month=1+(Math.floor(i/27)%12);
  const date=new Date(Date.UTC(2025,month-1,day)).toISOString();
  return claim(String(i),{valid_from:date,recorded_at:date,valid_to:i%5===0?new Date(Date.parse(date)+DAY).toISOString():null});
 });
 const start=performance.now();
 const result=claimsAt(rows,'2025-10-15T00:00:00.000Z');
 const elapsed=performance.now()-start;
 assert.ok(result.length>0);
 assert.ok(elapsed<150,`cached scrub took ${elapsed.toFixed(2)}ms`);
});
const DAY=24*60*60*1000;
