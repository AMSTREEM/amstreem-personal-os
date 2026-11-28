import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp01, deadlinePressure, priorityScore } from '../client/src/modules/today/priority-score.mjs';

test('priority score is a pure weighted sum of the four normalised signals', () => {
  assert.equal(priorityScore({ deadlinePressure: 1, goalWeight: 1, neglect: 1, statedEnergy: 1 }), 1);
  assert.equal(priorityScore({ deadlinePressure: 0, goalWeight: 0, neglect: 0, statedEnergy: 0 }), 0);
  assert.equal(priorityScore({ deadlinePressure: 1, goalWeight: 0, neglect: 0, statedEnergy: 0 }), 0.4);
  assert.equal(priorityScore({ deadlinePressure: 0, goalWeight: 1, neglect: 0, statedEnergy: 0 }), 0.25);
  assert.equal(priorityScore({ deadlinePressure: 0, goalWeight: 0, neglect: 1, statedEnergy: 0 }), 0.2);
  assert.equal(priorityScore({ deadlinePressure: 0, goalWeight: 0, neglect: 0, statedEnergy: 1 }), 0.15);
});

test('priority score clamps out-of-range and non-finite inputs', () => {
  assert.equal(clamp01(-4), 0);
  assert.equal(clamp01(8), 1);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(priorityScore({ deadlinePressure: 4, goalWeight: -1, neglect: Infinity, statedEnergy: 0.5 }), 0.475);
});

test('deadline pressure increases as the deadline approaches and is highest when due', () => {
  assert.equal(deadlinePressure(null, '2026-11-28'), 0);
  assert.ok(deadlinePressure('2026-11-28', '2026-11-28') > deadlinePressure('2026-12-05', '2026-11-28'));
  assert.ok(deadlinePressure('2026-11-27', '2026-11-28') >= deadlinePressure('2026-11-28', '2026-11-28'));
  assert.equal(deadlinePressure('2026-12-12', '2026-11-28'), 0);
});
