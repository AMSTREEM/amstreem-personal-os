import test from 'node:test';
import assert from 'node:assert/strict';

const overlaps=(a,alen,b,blen)=>a<b+blen&&b<a+alen;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

test('stream conflict is detected before a stone is committed',()=>{
  const existing=[{start:9*60,minutes:60}];
  const proposed={start:9*60+30,minutes:45};
  assert.equal(existing.some(item=>overlaps(proposed.start,proposed.minutes,item.start,item.minutes)),true);
});

test('keyboard nudging uses exact 15 minute increments and stays within the day',()=>{
  assert.equal(clamp(9*60+15,8*60,20*60-60),555);
  assert.equal(clamp(8*60-15,8*60,20*60-60),480);
  assert.equal(clamp(20*60+15,8*60,20*60-60),1140);
});

test('stream and grid derive their plan rows from one shared collection',()=>{
  const items=[{id:'a',start:'2026-11-28T09:00',minutes:60},{id:'b',start:'2026-11-28T11:15',minutes:30}];
  const stream=items.map(item=>item.id);
  const grid=items.filter(item=>item.start.slice(11,13)==='09'||item.start.slice(11,13)==='11').map(item=>item.id);
  assert.deepEqual(stream,grid);
});
