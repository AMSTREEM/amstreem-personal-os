import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import LatticeCanvas from './LatticeCanvas';
import { mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from '../modules/lattice/graph';


export default function LatticeWorkspace({ userId }: { userId: string }) {
  const [items, setItems] = useState<LatticeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [focusedItem, setFocusedItem] = useState<LatticeItem | null>(null);

  const load = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      setError('Your secure account connection is unavailable.');
      return;
    }
    setLoading(true);
    const { data, error: queryError } = await supabase
      .schema('public')
      .from('entities_v')
      .select('id,user_id,kind,title,body,source_table,source_id,created_at,archived_at')
      .eq('user_id', userId)
      .in('kind', ['ambition', 'goal', 'project', 'task'])
      .is('archived_at', null)
      .order('created_at', { ascending: true });
    if (queryError) {
      setError('The Lattice could not load your workspace data. ' + queryError.message);
      setLoading(false);
      return;
    }
    setItems(mapEntitiesToLatticeItems((data ?? []) as EntityViewRow[]));
    setError('');
    setLoading(false);
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  const linkItem = async (childId: string, parentId: string): Promise<boolean> => {
    if (!supabase) throw new Error('Your secure account connection is unavailable.');
    const child = items.find((item) => item.id === childId);
    const parent = items.find((item) => item.id === parentId);
    if (!child || !parent) throw new Error('The selected items are no longer available. Refresh the Lattice.');
    const valid =
      (parent.kind === 'ambition' && child.kind === 'goal') ||
      (parent.kind === 'goal' && (child.kind === 'project' || child.kind === 'task')) ||
      (parent.kind === 'project' && child.kind === 'task');
    if (!valid) throw new Error('Connect ambitions to goals, goals to projects or tasks, and projects to tasks.');

    const table = child.source_table === 'amstreem.life_items' ? 'life_items'
      : child.source_table === 'tasks' ? 'tasks'
        : child.source_table === 'projects' ? 'projects'
          : child.source_table === 'goals' ? 'goals'
            : null;
    if (!table) throw new Error('This source needs an Airlock adapter before it can be linked safely.');
    if (table === 'life_items' && parent.source_table !== 'amstreem.life_items') throw new Error('Relational life items can only be linked to another item from the same source.');

    const after: Record<string, unknown> = { ...child.body, updated_at: new Date().toISOString() };
    if (table === 'life_items') {
      after.parent_id = parent.source_id;
    } else if (child.kind === 'goal' && parent.kind === 'ambition') {
      after.parent_id = parent.source_id;
    } else if (child.kind === 'project' && parent.kind === 'goal') {
      after.goal_id = parent.source_id;
    } else if (child.kind === 'task' && parent.kind === 'project') {
      after.project_id = parent.source_id;
      const goalId = parent.body.goal_id;
      if (typeof goalId === 'string' && goalId) after.goal_id = goalId;
    } else if (child.kind === 'task' && parent.kind === 'goal') {
      after.goal_id = parent.source_id;
      delete after.project_id;
    }

    const { error: proposalError } = await supabase
      .schema('public')
      .from('proposals')
      .insert({
        user_id: userId,
        kind: 'link_entity',
        payload: {
          table,
          entity_id: child.source_id,
          before: child.body,
          after,
          relationship: { parent_entity_id: parent.id, parent_kind: parent.kind, parent_source_id: parent.source_id },
        },
        diff: {
          summary: 'Attach ' + child.kind + ' “' + child.title + '” to ' + parent.kind + ' “' + parent.title + '”.',
          before: { parent_id: child.parent_id },
          after: { parent_id: parent.id },
        },
        risk: 'low',
        status: 'pending',
      });
    if (proposalError) throw new Error('The link proposal could not be sent to Airlock. ' + proposalError.message);
    return false;
  };

  const markIntrinsic = async (item: LatticeItem, area: string) => {
    if (!supabase) throw new Error('Your secure account connection is unavailable.');
    if (item.kind !== 'task' || item.source_table !== 'tasks') {
      throw new Error('Intrinsic-area proposals are currently supported for workspace tasks only.');
    }
    const after = { ...item.body, intrinsic_area: area };
    const { error: proposalError } = await supabase
      .schema('public')
      .from('proposals')
      .insert({
        user_id: userId,
        kind: 'mark_intrinsic',
        payload: { table: 'tasks', entity_id: item.source_id, before: item.body, after },
        diff: {
          summary: 'Mark “' + item.title + '” as intrinsic to ' + area + '.',
          before: { intrinsic_area: item.body.intrinsic_area ?? null },
          after: { intrinsic_area: area },
        },
        risk: 'low',
        status: 'pending',
      });
    if (proposalError) throw new Error('The intrinsic-life proposal could not be sent to Airlock. ' + proposalError.message);
  };

  return (
    <section className="lattice-workspace">
      <div className="lattice-workspace-toolbar">
        <div>
          <span className="kicker">LIFE BLUEPRINT · LATTICE</span>
          <h2>Your life, connected.</h2>
          <p>Explore ambitions, goals, projects and tasks. Drag an unlinked item onto its parent to connect it.</p>
        </div>
        <button className="outline-button" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {error && <p className="lattice-load-error" role="alert"><AlertCircle size={14} />{error}</p>}
      {loading ? <div className="life-empty">Loading your Lattice…</div> : (
        <>
        <LatticeCanvas items={items} onLink={linkItem} onFocus={setFocusedItem} onMarkIntrinsic={markIntrinsic} />
        {focusedItem && <aside className="lattice-focus-panel"><button type="button" className="lattice-focus-close" onClick={() => setFocusedItem(null)} aria-label="Close item details">×</button><span className="kicker">{focusedItem.kind.toUpperCase()} · CONTEXT</span><h3>{focusedItem.title}</h3>{focusedItem.description && <p>{focusedItem.description}</p>}<div><span>STATUS</span><strong>{focusedItem.status}</strong></div><div><span>PRIORITY</span><strong>{focusedItem.priority}</strong></div>{focusedItem.due_date && <div><span>DUE</span><strong>{focusedItem.due_date}</strong></div>}</aside>}
        </>
      )}
    </section>
  );
}
