import type { SupabaseClient } from '@supabase/supabase-js';

export type LifeKind = 'goal' | 'project' | 'task';
export type LifeStatus = 'active' | 'completed' | 'archived';
export type LifePriority = 'low' | 'normal' | 'high';

type EntityViewRow = {
  id: string;
  user_id: string;
  kind: LifeKind;
  title: string;
  body: Record<string, unknown> | null;
  source_table: string;
  source_id: string;
  created_at: string;
  archived_at: string | null;
};

type EntityEdgeRow = { src: string; dst: string; type: string };

export type WorkspaceLifeItem = {
  id: string;
  source_id: string;
  source_table: string;
  body: Record<string, unknown>;
  user_id: string;
  kind: LifeKind;
  title: string;
  description: string;
  status: LifeStatus;
  priority: LifePriority;
  due_date: string | null;
  scheduled_start_at: string | null;
  estimated_effort_minutes: number | null;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
};

const stringValue = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

const priorityValue = (value: unknown): LifePriority =>
  value === 'high' || value === 'low' ? value : 'normal';

const dateValue = (value: unknown): string | null => {
  const valueString = stringValue(value);
  return valueString ? valueString.slice(0, 10) : null;
};

function parentSource(row: EntityViewRow): string | null {
  const body = row.body ?? {};
  if (row.source_table === 'projects') {
    const goalId = stringValue(body.goal_id);
    return goalId ? 'goals:' + goalId : null;
  }
  if (row.source_table === 'tasks') {
    const taskId = stringValue(body.parent_task_id);
    if (taskId) return 'tasks:' + taskId;
    const projectId = stringValue(body.project_id);
    if (projectId) return 'projects:' + projectId;
    const goalId = stringValue(body.goal_id);
    return goalId ? 'goals:' + goalId : null;
  }
  if (row.source_table === 'amstreem.life_items') {
    const parentId = stringValue(body.parent_id);
    return parentId ? 'amstreem.life_items:' + parentId : null;
  }
  return null;
}

export function mapWorkspaceLifeRows(rows: EntityViewRow[], edges: EntityEdgeRow[]): WorkspaceLifeItem[] {
  const idBySource = new Map(rows.map((row) => [row.source_table + ':' + row.source_id, row.id]));
  const edgeParentByChild = new Map<string, string>();
  for (const edge of edges) {
    if (edge.type === 'serves') edgeParentByChild.set(edge.dst, edge.src);
  }

  return rows.map((row) => {
    const body = row.body ?? {};
    const bodyStatus = stringValue(body.status);
    const archived = Boolean(row.archived_at) || bodyStatus === 'archived';
    const completed = body.done === true || bodyStatus === 'completed' || bodyStatus === 'done';
    const sourceParent = parentSource(row);
    const parentId = edgeParentByChild.get(row.id) ??
      (sourceParent ? idBySource.get(sourceParent) ?? null : null);
    const description = stringValue(body.detail) ?? stringValue(body.description) ?? '';
    const dueDate = dateValue(body.due_date) ?? dateValue(body.target_date);

    return {
      id: row.id,
      source_id: row.source_id,
      source_table: row.source_table,
      body,
      user_id: row.user_id,
      kind: row.kind,
      title: row.title,
      description,
      status: archived ? 'archived' : completed ? 'completed' : 'active',
      priority: priorityValue(body.priority),
      due_date: dueDate,
      scheduled_start_at: stringValue(body.scheduled_start_at),
      estimated_effort_minutes: typeof body.estimated_effort_minutes === 'number' && Number.isFinite(body.estimated_effort_minutes)
        ? Math.min(480, Math.max(15, Math.round(body.estimated_effort_minutes / 15) * 15))
        : null,
      parent_id: parentId,
      created_at: row.created_at,
      updated_at: stringValue(body.updated_at) ?? row.created_at,
    };
  });
}

/**
 * Read the canonical workspace projection plus user-authored graph edges.
 * entities_v is a security-invoker view, so the caller's RLS session remains
 * in force while both legacy snapshot rows and relational rows are combined.
 */
export async function fetchWorkspaceLifeItems(client: SupabaseClient<any, any, any, any, any>): Promise<WorkspaceLifeItem[]> {
  const { data, error } = await client
    .schema('public')
    .from('entities_v')
    .select('id,user_id,kind,title,body,source_table,source_id,created_at,archived_at')
    .in('kind', ['goal', 'project', 'task']);

  if (error) throw error;

  const { data: edgeData, error: edgeError } = await client
    .schema('public')
    .from('edges')
    .select('src,dst,type')
    .eq('type', 'serves');

  if (edgeError) throw edgeError;
  return mapWorkspaceLifeRows((data ?? []) as EntityViewRow[], (edgeData ?? []) as EntityEdgeRow[]);
}


export async function proposeLegacyTaskChange(
  client: SupabaseClient<any, any, any, any, any>,
  item: WorkspaceLifeItem,
  userId: string,
  after: Record<string, unknown> | null,
  changes: Record<string, unknown>,
  kind: string,
): Promise<string> {
  if (item.kind !== 'task' || item.source_table !== 'tasks') {
    throw new Error('Airlock snapshot changes currently support legacy workspace tasks only.');
  }
  const { data, error } = await client.schema('public').from('proposals').insert({
    user_id: userId,
    kind,
    payload: {
      table: 'tasks',
      entity_id: item.source_id,
      before: item.body,
      after,
    },
    diff: {
      item: item.title,
      changes,
    },
    risk: 'low',
    status: 'pending',
  }).select('id').single();

  if (error) throw error;
  return data.id as string;
}


/**
 * Persist a task's start time and effort. Snapshot-backed legacy tasks are
 * proposed to Airlock; relational life_items are updated through the caller's
 * authenticated Supabase session and existing RLS policies.
 */
export async function saveTaskSchedule(
  client: SupabaseClient<any, any, any, any, any>,
  item: WorkspaceLifeItem,
  userId: string,
  scheduledStartAt: string | null,
  estimatedEffortMinutes: number,
): Promise<void> {
  const effort = Math.min(480, Math.max(15, Math.round(estimatedEffortMinutes / 15) * 15));
  if (item.source_table === 'tasks' && item.kind === 'task') {
    await proposeLegacyTaskChange(
      client,
      item,
      userId,
      { ...item.body, due_date: scheduledStartAt ? scheduledStartAt.slice(0, 10) : item.due_date, scheduled_start_at: scheduledStartAt, estimated_effort_minutes: effort },
      {
        due_date: { from: item.due_date, to: scheduledStartAt ? scheduledStartAt.slice(0, 10) : item.due_date },
        scheduled_start_at: { from: item.scheduled_start_at, to: scheduledStartAt },
        estimated_effort_minutes: { from: item.estimated_effort_minutes, to: effort },
      },
      'task_schedule_change',
    );
    return;
  }
  if (item.source_table !== 'amstreem.life_items' || item.kind !== 'task') {
    throw new Error('This item cannot be scheduled from its current source.');
  }
  const { error } = await client.from('life_items')
    .update({ due_date: scheduledStartAt ? scheduledStartAt.slice(0, 10) : item.due_date, scheduled_start_at: scheduledStartAt, estimated_effort_minutes: effort })
    .eq('id', item.source_id)
    .eq('user_id', userId);
  if (error) throw error;
}
