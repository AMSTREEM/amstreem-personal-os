import { describe, expect, it } from 'vitest';
import { findNextAvailableDate, isOverCapacity } from './capacity';

describe('Stream capacity', () => {
  it('previews overload before a task is dropped', () => {
    expect(isOverCapacity(240, 90, 60, 6)).toBe(true);
    expect(isOverCapacity(180, 60, 60, 6)).toBe(false);
  });

  it('suggests the nearest later day with enough remaining capacity', () => {
    const days = [{ key: 'mon' }, { key: 'tue' }, { key: 'wed' }, { key: 'thu' }];
    expect(findNextAvailableDate(days, 'mon', { tue: 300, wed: 120 }, { tue: 60, wed: 60 }, 120, 6)).toBe('wed');
  });

  it('returns no suggestion when the week has no room', () => {
    const days = [{ key: 'mon' }, { key: 'tue' }];
    expect(findNextAvailableDate(days, 'mon', { tue: 360 }, { tue: 60 }, 60, 6)).toBeNull();
  });
});
