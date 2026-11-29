import type { Edge, Node } from '@xyflow/react';

export type LatticeKind = 'ambition' | 'goal' | 'project' | 'task';
export type EntityViewRow = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: Record<string, unknown>;
  source_table: string | null;
  source_id: string | null;
  created_at: string;
  archived_at: string | null;
};
export type LatticeItem = {
  id: string;
  parent_id: string | null;
  kind: LatticeKind;
  title: string;
  description: string;
  status: string;
  due_date: string | null;
  user_id: string;
  priority: string;
  created_at: string;
  source_table: string;
  source_id: string;
  body: Record<string, unknown>;
};
export type LatticeNodeData = {
  item: LatticeItem;
  progress: number;
  nextAction: string | null;
  blocker: string | null;
  lastTouched: string;
  isOrphan: boolean;
  [key: string]: unknown;
};

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

export function mapEntitiesToLatticeItems(rows: EntityViewRow[]): LatticeItem[] {
  const eligible = rows.filter((row) =>
    ['ambition', 'goal', 'project', 'task'].includes(row.kind) &&
    !row.archived_at &&
    row.source_table !== null &&
    row.source_id !== null
  );
  const sourceIds = new Map(
    eligible.map((row) => [row.source_table + ':' + row.source_id, row.id]),
  );

  return eligible.map((row) => {
    const body = row.body ?? {};
    let parentSource: string | null = null;
    let parentTable: string | null = null;

    if (row.source_table === 'amstreem.life_items') {
      parentSource = text(body.parent_id);
      parentTable = 'amstreem.life_items';
    } else if (row.kind === 'goal') {
      parentSource = text(body.parent_id);
      parentTable = 'learning_paths';
    } else if (row.kind === 'project') {
      parentSource = text(body.goal_id);
      parentTable = 'goals';
    } else if (row.kind === 'task') {
      parentSource = text(body.project_id) ?? text(body.goal_id);
      parentTable = text(body.project_id) ? 'projects' : 'goals';
    }

    const status = text(body.status) ?? (body.done === true ? 'completed' : 'active');
    return {
      id: row.id,
      parent_id: parentSource && parentTable ? sourceIds.get(parentTable + ':' + parentSource) ?? null : null,
      kind: row.kind as LatticeKind,
      title: row.title,
      description: text(body.description) ?? text(body.detail) ?? '',
      status,
      due_date: text(body.due_date) ?? text(body.target_date),
      user_id: row.user_id,
      priority: text(body.priority) ?? 'normal',
      created_at: row.created_at,
      source_table: row.source_table!,
      source_id: row.source_id!,
      body,
    };
  });
}

export function buildLatticeGraph(items: LatticeItem[]) {
  const visible = items.filter((item) => item.status !== 'archived');
  const counts = new Map<string, number>();
  const childrenByParent = new Map<string, LatticeItem[]>();
  for (const item of visible) {
    if (!item.parent_id) continue;
    const siblings = childrenByParent.get(item.parent_id) ?? [];
    siblings.push(item);
    childrenByParent.set(item.parent_id, siblings);
  }
  const nodes: Node<LatticeNodeData>[] = visible.map((item) => {
    const row = counts.get(item.kind) ?? 0;
    counts.set(item.kind, row + 1);
    const isOrphan = (item.kind === 'project' || item.kind === 'task') && !item.parent_id;
    const x = isOrphan ? 980 : item.kind === 'ambition' ? 30 : item.kind === 'goal' ? 250 : item.kind === 'project' ? 520 : 800;
    const children = childrenByParent.get(item.id) ?? [];
    const completedChildren = children.filter((child) => child.status === 'completed').length;
    const progress = children.length ? completedChildren / children.length : item.status === 'completed' ? 1 : 0;
    const nextAction = children.find((child) => child.kind === 'task' && child.status !== 'completed')?.title ?? null;
    const blocker = text(item.body.blocker) ?? (item.status === 'blocked' ? 'Blocked' : null);
    return {
      id: item.id,
      type: 'semantic',
      position: { x: x + (item.parent_id ? (row % 2) * 32 : 0), y: 64 + row * 138 },
      data: { item, progress, nextAction, blocker, lastTouched: text(item.body.updated_at) ?? item.created_at, isOrphan },
    };
  });
  const ids = new Set(visible.map((item) => item.id));
  const edges: Edge[] = visible
    .filter((item) => item.parent_id && ids.has(item.parent_id))
    .map((item) => ({
      id: 'e-' + item.parent_id + '-' + item.id,
      source: item.parent_id!,
      target: item.id,
      type: 'smoothstep',
      animated: false,
      style: { stroke: 'var(--accent-700)', strokeWidth: 1.5 },
    }));
  return { nodes, edges };
}
