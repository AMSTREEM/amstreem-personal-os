import { describe, expect, it } from 'vitest';
import { mapWorkspaceLifeRows } from './life-items';

const row = (overrides: Record<string, unknown>) => ({
  id: 'entity-' + String(overrides.source_id),
  user_id: 'user-1',
  kind: 'task',
  title: 'Item',
  body: {},
  source_table: 'tasks',
  source_id: 'task-1',
  created_at: '2026-11-01T00:00:00.000Z',
  archived_at: null,
  ...overrides,
});

describe('workspace entity projection', () => {
  it('maps legacy goal, project and task rows into one connected hierarchy', () => {
    const rows = [
      row({ id: 'goal-view', kind: 'goal', title: 'Goal', source_table: 'goals', source_id: 'g1', body: { status: 'active', target_date: '2026-12-01' } }),
      row({ id: 'project-view', kind: 'project', title: 'Project', source_table: 'projects', source_id: 'p1', body: { goal_id: 'g1', description: 'Build it', status: 'active' } }),
      row({ id: 'task-view', kind: 'task', title: 'Task', source_table: 'tasks', source_id: 't1', body: { project_id: 'p1', due_date: '2026-11-30', priority: 'high', done: false } }),
    ];
    const items = mapWorkspaceLifeRows(rows as never, []);
    expect(items.map(item => item.parent_id)).toEqual([null, 'goal-view', 'project-view']);
    expect(items[2]).toMatchObject({ status: 'active', priority: 'high', due_date: '2026-11-30' });
    expect(items[1].description).toBe('Build it');
  });

  it('uses explicit graph edges before inferred legacy parent fields', () => {
    const rows = [
      row({ id: 'goal-view', kind: 'goal', source_table: 'goals', source_id: 'g1' }),
      row({ id: 'project-view', kind: 'project', source_table: 'projects', source_id: 'p1', body: { goal_id: 'g1' } }),
    ];
    const items = mapWorkspaceLifeRows(rows as never, [{ src: 'alternate-parent', dst: 'project-view', type: 'serves' }]);
    expect(items[1].parent_id).toBe('alternate-parent');
  });

  it('maps completed and archived snapshot rows without mutating source data', () => {
    const source = row({ body: { done: true } });
    const archived = row({ id: 'archived-view', source_id: 'archived-1', archived_at: '2026-11-20T00:00:00.000Z' });
    const items = mapWorkspaceLifeRows([source, archived] as never, []);
    expect(items[0].status).toBe('completed');
    expect(items[1].status).toBe('archived');
    expect(source.body).toEqual({ done: true });
  });
});


describe('persistent River scheduling projection', () => {
  it('maps saved start time and effort from legacy task snapshots', () => {
    const start = '2026-11-30T09:15:00.000Z';
    const items = mapWorkspaceLifeRows([
      row({ id: 'scheduled-task', source_table: 'tasks', source_id: 'task-scheduled', body: {
        due_date: '2026-11-30',
        scheduled_start_at: start,
        estimated_effort_minutes: 90,
      } }),
    ] as never, []);
    expect(items[0]).toMatchObject({
      due_date: '2026-11-30',
      scheduled_start_at: start,
      estimated_effort_minutes: 90,
    });
  });

  it('bounds effort to supported 15-minute increments', () => {
    const items = mapWorkspaceLifeRows([
      row({ id: 'short-task', source_id: 'short', body: { estimated_effort_minutes: 4 } }),
      row({ id: 'long-task', source_id: 'long', body: { estimated_effort_minutes: 999 } }),
      row({ id: 'invalid-task', source_id: 'invalid', body: { estimated_effort_minutes: 'unknown' } }),
    ] as never, []);
    expect(items.map(item => item.estimated_effort_minutes)).toEqual([15, 480, null]);
  });
});
