import { describe, expect, it } from 'vitest';
import { buildLatticeGraph, mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from './graph';

const item = (n: number, kind: LatticeItem['kind'], parent_id: string | null = null): LatticeItem => ({
  id: 'n' + n, user_id: 'u', parent_id, kind, title: 'Node ' + n, description: '',
  status: 'active', due_date: null, priority: 'normal', created_at: '2026-01-01',
  source_table: 'tasks', source_id: 's' + n, body: {},
});
const entity = (id: string, kind: string, source_table: string, source_id: string, body: Record<string, unknown> = {}): EntityViewRow => ({
  id, user_id: 'u', kind, title: id, source_table, source_id, body, created_at: '2026-01-01', archived_at: null,
});

describe('Lattice graph builder', () => {
  it('maps workspace snapshot relationships into stable entity-view IDs', () => {
    const rows = [
      entity('g1', 'goal', 'goals', 'goal-source'),
      entity('p1', 'project', 'projects', 'project-source', { goal_id: 'goal-source' }),
      entity('t1', 'task', 'tasks', 'task-source', { project_id: 'project-source' }),
    ];
    const mapped = mapEntitiesToLatticeItems(rows);
    expect(mapped.find((row) => row.id === 'p1')?.parent_id).toBe('g1');
    expect(mapped.find((row) => row.id === 't1')?.parent_id).toBe('p1');
  });

  it('maps legacy relational parent IDs without changing their source records', () => {
    const rows = [
      entity('goal-view', 'goal', 'amstreem.life_items', 'goal-row'),
      entity('task-view', 'task', 'amstreem.life_items', 'task-row', { parent_id: 'goal-row' }),
    ];
    expect(mapEntitiesToLatticeItems(rows).find((row) => row.id === 'task-view')?.parent_id).toBe('goal-view');
  });

  it('keeps orphan nodes visible without inventing an edge', () => {
    const graph = buildLatticeGraph([item(1, 'task')]);
    expect(graph.nodes).toHaveLength(1);
    expect(graph.nodes[0].data.isOrphan).toBe(true);
    expect(graph.edges).toHaveLength(0);
  });

  it('builds 1,500 nodes and preserves parent edges within the render budget', () => {
    const items = [
      item(0, 'goal'),
      ...Array.from({ length: 499 }, (_, index) => item(index + 1, 'project', 'n0')),
      ...Array.from({ length: 1000 }, (_, index) => item(index + 500, 'task', 'n1')),
    ];
    const start = performance.now();
    const graph = buildLatticeGraph(items);
    const elapsed = performance.now() - start;
    expect(graph.nodes).toHaveLength(1500);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(100);
  });
});
