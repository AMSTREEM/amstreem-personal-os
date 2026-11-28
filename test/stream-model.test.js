import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCapacityProfile, findPlanConflicts, isOverCapacity, slotForCoordinate } from '../client/src/modules/stream/stream-model.mjs';

test('capacity profile narrows around fixed commitments and keeps 15-minute slots', () => {
  const profile = buildCapacityProfile({
    capacityMinutes: 360,
    commitments: [{ start: '2026-11-28T09:00', minutes: 60 }]
  });
  assert.equal(profile.length, 48);
  assert.equal(profile[0].minute, 480);
  assert.equal(profile[4].minute, 540);
  assert.equal(profile[4].blocked, true);
  assert.ok(profile[4].width < profile[0].width);
  assert.equal(profile[0].blocked, false);
});

test('overlap detection excludes the item being moved', () => {
  const items = [
    { id: 'event-1', start: '2026-11-28T09:00', minutes: 60 },
    { id: 'event-2', start: '2026-11-28T11:00', minutes: 30 }
  ];
  assert.deepEqual(findPlanConflicts(items, 555, 30).map(item => item.id), ['event-1']);
  assert.deepEqual(findPlanConflicts(items, 555, 30, 'event-1'), []);
});

test('capacity detects overload before a placement is committed', () => {
  const items = [{ id: 'event-1', minutes: 240 }, { id: 'task-1', minutes: 90 }];
  assert.equal(isOverCapacity(items, 360, 45), true);
  assert.equal(isOverCapacity(items, 360, 30), false);
});

test('pointer positions snap to quarter-hour boundaries', () => {
  assert.equal(slotForCoordinate(50, { left: 0, width: 100 }), 840);
  assert.equal(slotForCoordinate(0, { left: 0, width: 100 }), 480);
  assert.equal(slotForCoordinate(100, { left: 0, width: 100 }), 1185);
});
