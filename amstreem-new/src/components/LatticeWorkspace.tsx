import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import LatticeCanvas from './LatticeCanvas';
import { mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from '../modules/lattice/graph';

type WorkspaceSnapshot = { tables?: Record<string, unknown[]> };
type WorkspaceRow = { data: WorkspaceSnapshot; version: number };
type SnapshotItem = Record<string, unknown>;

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

  const linkItem = async (childId: string, parentId: string) => {
    if (!supabase) throw new Error('Your secure account connection is unavailable.');
    const child = items.find((item) => item.id === childId);
    const parent = items.find((item) => item.id === parentId);
    if (!child || !parent) throw new Error('The selected items are no longer available. Refresh the Lattice.');
    const valid =
      (parent.kind === 'ambition' && child.kind === 'goal') ||
      (parent.kind === 'goal' && (child.kind === 'project' || child.kind === 'task')) ||
      (parent.kind === 'project' && child.kind === 'task');
    if (!valid) throw new Error('Connect a goal to an ambition, a project to a goal, or a task to a project or goal.');

    if (child.source_table === 'amstreem.life_items') {
      const { data, error: updateError } = await supabase
        .from('life_items')
        .update({ parent_id: parent.source_id })
        .eq('id', child.source_id)
        .select('id')
        .maybeSingle();
      if (updateError || !data) throw new Error(updateError?.message ?? 'The item could not be linked.');
    } else {
      const { data: workspace, error: readError } = await supabase
        .schema('public')
        .from('personal_os_workspaces')
        .select('data,version')
        .maybeSingle();
      if (readError || !workspace) throw new Error(readError?.message ?? 'Your workspace snapshot could not be read.');
      const current = workspace as WorkspaceRow;
      const next = JSON.parse(JSON.stringify(current.data)) as WorkspaceSnapshot;
      const table = next.tables?.[child.source_table];
      if (!Array.isArray(table)) throw new Error('This item source cannot be updated safely.');
      const row = table.find((candidate) =>
        candidate && typeof candidate === 'object' && String((candidate as SnapshotItem).id ?? '') === child.source_id
      ) as SnapshotItem | undefined;
      if (!row) throw new Error('This item changed in another session. Refresh and try again.');

      if (child.kind === 'goal' && parent.kind === 'ambition') {
        row.parent_id = parent.source_id;
      } else if (child.kind === 'project' && parent.kind === 'goal') {
        row.goal_id = parent.source_id;
      } else if (child.kind === 'task' && parent.kind === 'project') {
        row.project_id = parent.source_id;
        const goalId = parent.body.goal_id;
        if (typeof goalId === 'string' && goalId) row.goal_id = goalId;
      } else if (child.kind === 'task' && parent.kind === 'goal') {
        row.goal_id = parent.source_id;
        delete row.project_id;
      } else {
        throw new Error('This relationship is not supported for the selected item types.');
      }

      const { data: saved, error: saveError } = await supabase
        .schema('public')
        .from('personal_os_workspaces')
        .update({ data: next, version: current.version + 1, updated_at: new Date().toISOString() })
        .eq('version', current.version)
        .select('version')
        .maybeSingle();
      if (saveError || !saved) throw new Error(saveError?.message ?? 'Your workspace changed elsewhere. Refresh and retry the link.');
    }
    await load();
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
        <LatticeCanvas items={items} onLink={linkItem} onFocus={setFocusedItem} />
        {focusedItem && <aside className="lattice-focus-panel"><button type="button" className="lattice-focus-close" onClick={() => setFocusedItem(null)} aria-label="Close item details">×</button><span className="kicker">{focusedItem.kind.toUpperCase()} · CONTEXT</span><h3>{focusedItem.title}</h3>{focusedItem.description && <p>{focusedItem.description}</p>}<div><span>STATUS</span><strong>{focusedItem.status}</strong></div><div><span>PRIORITY</span><strong>{focusedItem.priority}</strong></div>{focusedItem.due_date && <div><span>DUE</span><strong>{focusedItem.due_date}</strong></div>}</aside>}
      )}
    </section>
  );
}
