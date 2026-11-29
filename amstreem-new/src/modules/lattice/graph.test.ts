import { describe, expect, it } from 'vitest';
import { buildLatticeGraph, type LatticeItem } from './graph';

const item = (
  n: number,
  kind: 'goal' | 'project' | 'task',
  parent_id: string | null = null,
  status = 'active',
): LatticeItem => ({
  id: 'n' + n,
  user_id: 'u',
  parent_id,
  kind,
  title: 'Node ' + n,
  description: '',
  status,
  due_date: null,
  priority: 'normal',
  created_at: '2026-01-01',
});

describe('Lattice graph builder', () => {
  it('builds a 1,500-node graph while preserving valid parent edges', () => {
    const items = [
      item(0, 'goal'),
      ...Array.from({ length: 499 }, (_, i) => item(i + 1, 'project', 'n0')),
      ...Array.from({ length: 1000 }, (_, i) => item(i + 500, 'task', 'n1')),
    ];
    const start = performance.now();
    const graph = buildLatticeGraph(items);
    const elapsed = performance.now() - start;

    expect(graph.nodes).toHaveLength(1500);
    expect(graph.edges).toHaveLength(1499);
    expect(elapsed).toBeLessThan(500);
  });

  it('keeps unlinked work on the outer rim without inventing an edge', () => {
    const graph = buildLatticeGraph([item(1, 'task')]);
    expect(graph.nodes).toHaveLength(1);
    expect(graph.nodes[0].data.isOrphan).toBe(true);
    expect(graph.nodes[0].position.y).toBeLessThan(0);
    expect(graph.edges).toHaveLength(0);
  });

  it('treats work whose parent is missing or archived as orphaned', () => {
    const graph = buildLatticeGraph([
      item(1, 'goal'),
      item(2, 'project', 'missing'),
      item(3, 'task', 'n1', 'archived'),
      item(4, 'task', 'n3'),
    ]);
    expect(graph.nodes.map((node) => node.id)).toEqual(['n1', 'n2', 'n4']);
    expect(graph.nodes.find((node) => node.id === 'n2')?.data.isOrphan).toBe(true);
    expect(graph.nodes.find((node) => node.id === 'n4')?.data.isOrphan).toBe(true);
    expect(graph.edges).toHaveLength(0);
  });
});
