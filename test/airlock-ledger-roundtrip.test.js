import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRowChange, undoRowChange } from '../client/src/modules/airlock/ledger-model.mjs';

const roundTrip = (table, before, after) => {
  const applied = applyRowChange([before], { id: before.id, before, after });
  assert.deepEqual(applied, [after], table + ' applies the proposed state');
  const restored = undoRowChange(applied, { id: before.id, before, after });
  assert.deepEqual(restored, [before], table + ' restores the exact prior state');
};

test('task approval and undo round-trip exact prior state', () => {
  roundTrip('tasks',
    {id:7,title:'Draft report',done:0,priority:2,detail:'Keep the source notes'},
    {id:7,title:'Draft report',done:1,priority:2,detail:'Keep the source notes'});
});

test('schedule block approval and undo round-trip exact timestamps and metadata', () => {
  roundTrip('calendar_events',
    {id:12,title:'Review',start_at:'2026-11-28T15:00',end_at:'2026-11-28T16:00',description:'Portfolio',all_day:0},
    {id:12,title:'Review',start_at:'2026-11-28T16:00',end_at:'2026-11-28T17:00',description:'Portfolio',all_day:0});
});

test('habit approval and undo round-trip exact settings', () => {
  roundTrip('habits',
    {id:4,title:'Read',emoji:'◉',frequency:'daily',goal_id:2,sort_order:1},
    {id:4,title:'Read',emoji:'◉',frequency:'weekdays',goal_id:2,sort_order:1});
});

test('undo refuses to overwrite a newer edit', () => {
  const before={id:1,title:'Original'},after={id:1,title:'Approved'},newer={id:1,title:'Edited later'};
  assert.throws(()=>undoRowChange([newer],{id:1,before,after}),/changed after approval/);
});

test('insert and delete changes are also reversible', () => {
  const created={id:5,title:'New task'};
  assert.deepEqual(undoRowChange([created],{id:5,before:null,after:created}),[]);
  assert.deepEqual(undoRowChange([],{id:5,before:created,after:null}),[created]);
});
