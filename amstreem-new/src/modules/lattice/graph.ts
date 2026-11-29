import type { Edge, Node } from '@xyflow/react';

export type LatticeItem = {
  id: string;
  parent_id: string | null;
  kind: 'goal' | 'project' | 'task';
  title: string;
  description: string;
  status: string;
  due_date: string | null;
  user_id: string;
  priority: string;
  created_at: string;
};

export type LatticeNodeData = {
  item: LatticeItem;
  isOrphan: boolean;
  [key: string]: unknown;
};

/**
 * Place connected work in semantic columns and keep unlinked work on the
 * outer rim. Missing/archived parents are treated as orphans, never silently
 * attached to an unrelated item.
 */
export function buildLatticeGraph(items: LatticeItem[]) {
  const visible = items.filter((item) => item.status !== 'archived');
  const ids = new Set(visible.map((item) => item.id));
  const counts = new Map<string, number>();

  const nodes: Node<LatticeNodeData>[] = visible.map((item) => {
    const row = counts.get(item.kind) ?? 0;
    counts.set(item.kind, row + 1);
    const isOrphan = item.kind !== 'goal' && (!item.parent_id || !ids.has(item.parent_id));

    const position = isOrphan
      ? { x: 80 + (row % 4) * 260, y: -170 - Math.floor(row / 4) * 135 }
      : {
          x: item.kind === 'goal' ? 80 : item.kind === 'project' ? 390 : 720,
          y: 80 + row * 150,
        };

    return {
      id: item.id,
      type: 'semantic',
      position,
      data: { item, isOrphan },
    };
  });

  const edges: Edge[] = visible
    .filter((item) => item.parent_id && ids.has(item.parent_id))
    .map((item) => ({
      id: 'e-' + item.parent_id + '-' + item.id,
      source: item.parent_id!,
      target: item.id,
      type: 'lineage',
      animated: false,
      data: { relation: item.kind === 'project' ? 'goal-project' : 'project-task' },
      style: { stroke: item.kind === 'project' ? 'var(--observed)' : 'var(--recommended)', strokeWidth: 1.7 },
    }));

  return { nodes, edges };
}
