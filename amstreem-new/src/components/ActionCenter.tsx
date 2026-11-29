import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock3, ShieldCheck, Undo2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { HoldButton } from '../design/primitives';
import { mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from '../modules/lattice/graph';

type Task = LatticeItem;
type Proposal = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  diff: Record<string, unknown>;
  risk: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  decided_at: string | null;
};
type LedgerEntry = {
  id: string;
  proposal_id: string | null;
  result: Record<string, unknown>;
  undo_payload: Record<string, unknown>;
  actor: string;
  created_at: string;
};
type PermissionCategory = 'task_updates' | 'schedule_changes' | 'habit_updates' | 'intelligence_decisions';
type PermissionMode = 'ask' | 'allow';
const permissionCategories: { id: PermissionCategory; label: string; description: string }[] = [
  { id: 'task_updates', label: 'Task updates', description: 'Complete, reopen or reschedule tasks.' },
  { id: 'schedule_changes', label: 'Schedule changes', description: 'Create, move or remove planned blocks.' },
  { id: 'habit_updates', label: 'Habit updates', description: 'Record or revise habit check-ins.' },
  { id: 'intelligence_decisions', label: 'Intelligence decisions', description: 'Record a decision from an Intelligence thread.' },
];
const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const stringify = (value: unknown) => JSON.stringify(value, null, 2);

export default function ActionCenter({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [permissions, setPermissions] = useState<Record<PermissionCategory, PermissionMode>>({
    task_updates: 'ask', schedule_changes: 'ask', habit_updates: 'ask', intelligence_decisions: 'ask',
  });
  const [selectedTask, setSelectedTask] = useState('');
  const [taskAction, setTaskAction] = useState<'complete_task' | 'reopen_task'>('complete_task');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const [entityResult, proposalResult, ledgerResult, permissionResult] = await Promise.all([
      supabase.schema('public').from('entities_v')
        .select('id,user_id,kind,title,body,source_table,source_id,created_at,archived_at')
        .eq('user_id', userId).eq('kind', 'task').is('archived_at', null),
      supabase.schema('public').from('proposals')
        .select('id,kind,payload,diff,risk,status,created_at,decided_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(60),
      supabase.schema('public').from('ledger')
        .select('id,proposal_id,result,undo_payload,actor,created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(60),
      supabase.from('action_permissions').select('category,mode').eq('user_id', userId),
    ]);
    const firstError = entityResult.error || proposalResult.error || ledgerResult.error;
    if (firstError) setMessage('Airlock data could not be loaded. ' + firstError.message);
    else {
      setTasks(mapEntitiesToLatticeItems((entityResult.data || []) as EntityViewRow[]).filter((item) => item.kind === 'task'));
      setProposals((proposalResult.data || []) as Proposal[]);
      setLedger((ledgerResult.data || []) as LedgerEntry[]);
      const next = { task_updates: 'ask', schedule_changes: 'ask', habit_updates: 'ask', intelligence_decisions: 'ask' } as Record<PermissionCategory, PermissionMode>;
      if (!permissionResult.error) for (const row of permissionResult.data || []) {
        if (row.category in next && (row.mode === 'ask' || row.mode === 'allow')) next[row.category as PermissionCategory] = row.mode;
      }
      setPermissions(next);
      if (permissionResult.error) setMessage('Action history loaded, but category permissions could not be read. ' + permissionResult.error.message);
      else setMessage('');
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [userId]);

  const apply = async (proposal: Proposal) => {
    if (!supabase) return;
    setBusyId(proposal.id);
    const { error } = await supabase.schema('public').rpc('apply_airlock_proposal', { p_proposal_id: proposal.id });
    if (error) setMessage('Airlock refused this action. Nothing was marked complete. ' + error.message);
    else setMessage('Approved. The change and its undo record were written together to the Ledger.');
    await load();
    setBusyId('');
  };

  const reject = async (proposal: Proposal) => {
    if (!supabase || busyId) return;
    setBusyId(proposal.id);
    const { error } = await supabase.schema('public').rpc('reject_airlock_proposal', { p_proposal_id: proposal.id });
    if (error) setMessage('Rejection is not available until the transactional reject function is installed. ' + error.message);
    else setMessage('Proposal rejected and recorded in the Ledger.');
    await load();
    setBusyId('');
  };

  const undo = async (entry: LedgerEntry) => {
    if (!supabase || busyId) return;
    setBusyId(entry.id);
    const { error } = await supabase.schema('public').rpc('undo_airlock_entry', { p_ledger_id: entry.id });
    if (error) setMessage('Undo refused to overwrite newer work. ' + error.message);
    else setMessage('Undo completed and recorded as a new Ledger entry.');
    await load();
    setBusyId('');
  };

  const createTaskProposal = async () => {
    if (!supabase || busyId || !selectedTask) return;
    const task = tasks.find((item) => item.id === selectedTask);
    if (!task) return;
    const table = task.source_table === 'tasks' ? 'tasks' : task.source_table === 'amstreem.life_items' ? 'life_items' : null;
    if (!table) { setMessage('This task source does not have an Airlock adapter yet.'); return; }
    const nextStatus = taskAction === 'complete_task' ? 'completed' : 'active';
    const now = new Date().toISOString();
    const after = task.source_table === 'tasks'
      ? { ...task.body, done: nextStatus === 'completed', status: nextStatus, updated_at: now }
      : { ...task.body, status: nextStatus, completed_at: nextStatus === 'completed' ? now : null, updated_at: now };
    setBusyId(task.id);
    const { data, error } = await supabase.schema('public').from('proposals').insert({
      user_id: userId,
      kind: taskAction,
      payload: { table, entity_id: task.source_id, before: task.body, after },
      diff: { summary: (taskAction === 'complete_task' ? 'Complete ' : 'Reopen ') + '“' + task.title + '”.', before: { status: task.status }, after: { status: nextStatus } },
      risk: 'low',
      status: 'pending',
    }).select('id,kind,payload,diff,risk,status,created_at,decided_at').single();
    if (error || !data) {
      setMessage('Could not prepare this action. ' + (error?.message ?? 'No proposal was returned.'));
    } else {
      setSelectedTask('');
      const canAutoApprove = permissions.task_updates === 'allow' && table === 'tasks' && data.risk === 'low';
      if (canAutoApprove) await apply(data as Proposal);
      else { setMessage('Proposal created. No task data changes until you approve it.'); await load(); }
    }
    setBusyId('');
  };

  const changePermission = async (category: PermissionCategory, mode: PermissionMode) => {
    if (!supabase || busyId) return;
    setBusyId(category);
    const { error } = await supabase.from('action_permissions').upsert({
      user_id: userId, category, mode, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,category' });
    if (error) setMessage('Could not save this category permission. ' + error.message);
    else {
      setPermissions((current) => ({ ...current, [category]: mode }));
      setMessage(mode === 'ask' ? 'This category will ask before every action.' : 'Low-risk actions in this category may be auto-approved. Medium and high risk always require a hold.');
    }
    setBusyId('');
  };

  const pending = proposals.filter((proposal) => proposal.status === 'pending');
  const undoneLedgerIds = new Set(ledger.map((entry) => entry.result.undo_of).filter((value): value is string => typeof value === 'string'));
  const formatProposal = (proposal: Proposal) => typeof proposal.diff.summary === 'string' ? proposal.diff.summary : proposal.kind.replace(/_/g, ' ');

  return (
    <section className="action-center">
      <div className="action-intro">
        <div><span className="kicker">AIRLOCK · CONTROLLED INITIATIVE</span><h2>Useful action, <em>on your terms.</em></h2><p>Every proposed change waits for your approval unless you explicitly allow low-risk actions in its category. Approvals and undos are recorded in an append-only Ledger.</p></div>
        <div className="action-shield"><ShieldCheck size={23} /></div>
      </div>

      <div className="action-permission-grid">
        {permissionCategories.map((category) => (
          <article className="action-permission" key={category.id}>
            <div><span className="kicker">{category.label.toUpperCase()}</span><p>{category.description}</p></div>
            <div className="action-mode-buttons">
              <button className={permissions[category.id] === 'ask' ? 'selected' : ''} disabled={busyId === category.id} onClick={() => void changePermission(category.id, 'ask')}>Ask first</button>
              <button className={permissions[category.id] === 'allow' ? 'selected' : ''} disabled={busyId === category.id} onClick={() => void changePermission(category.id, 'allow')}>Allow low risk</button>
            </div>
          </article>
        ))}
      </div>

      <div className="action-proposer">
        <div><span className="kicker">PREPARE A TASK ACTION</span><h3>Make a reversible task change.</h3></div>
        <div className="action-compose">
          <label>Action<select value={taskAction} onChange={(event) => setTaskAction(event.target.value as typeof taskAction)}><option value="complete_task">Complete a task</option><option value="reopen_task">Reopen a task</option></select></label>
          <label>Task<select value={selectedTask} onChange={(event) => setSelectedTask(event.target.value)}><option value="">Choose a task…</option>{tasks.filter((task) => taskAction === 'complete_task' ? task.status === 'active' : task.status === 'completed').map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
          <button disabled={!selectedTask || Boolean(busyId)} onClick={() => void createTaskProposal()}>{busyId ? 'Working…' : 'Prepare action'} <ArrowUpRight size={14} /></button>
        </div>
      </div>

      <div className="action-section-heading"><div><span className="kicker">WAITING FOR YOU</span><h3>Approval queue</h3></div><span>{pending.length} PENDING</span></div>
      {loading ? <div className="action-empty">Loading proposals and Ledger…</div> : pending.length ? (
        <div className="action-list">
          {pending.map((proposal) => {
            const targetTable = String(proposal.payload.table ?? '');
            const canApply = ['tasks', 'calendar_events', 'habits'].includes(targetTable);
            return (
            <article className="action-row" key={proposal.id} data-lens-target={proposal.id} data-lens-kind="proposal">
              <div className="action-row-icon"><Clock3 size={16} /></div>
              <div className="action-row-copy">
                <strong>{formatProposal(proposal)}</strong>
                <p>{proposal.kind.replace(/_/g, ' ')} · {proposal.risk.toUpperCase()} RISK</p>
                <details className="action-diff-details"><summary>Review before / after diff</summary><pre>{stringify(proposal.diff)}</pre></details>
                <span>PROPOSED · {formatDate(proposal.created_at)}</span>
                {!canApply && <span className="action-pending-schema">Waiting for the additive Step 10 Airlock SQL approval.</span>}
              </div>
              <div className="action-row-buttons">
                <HoldButton disabled={Boolean(busyId) || !canApply} onApprove={() => void apply(proposal)} label="Hold to approve" />
                <button type="button" disabled onClick={() => void reject(proposal)} title="The transactional rejection RPC is awaiting approval and installation." aria-label="Reject unavailable"><X size={14} /></button>
              </div>
            </article>
            );
          })}
        </div>
      ) : <div className="action-empty">No proposals are waiting for approval.</div>}

      <div className="action-section-heading"><div><span className="kicker">APPEND-ONLY RECORD</span><h3>Ledger history</h3></div><span>{ledger.length} RECENT ENTRIES</span></div>
      {ledger.length ? (
        <div className="action-list">
          {ledger.map((entry) => {
            const status = typeof entry.result.status === 'string' ? entry.result.status : 'recorded';
            const canUndo = Object.keys(entry.undo_payload || {}).length > 0 && !undoneLedgerIds.has(entry.id);
            return (
              <article className="action-row" key={entry.id}>
                <div className="action-row-icon">{status === 'approved' ? <CheckCircle2 size={16} /> : <Undo2 size={16} />}</div>
                <div className="action-row-copy">
                  <strong>{typeof entry.result.kind === 'string' ? entry.result.kind.replace(/_/g, ' ') : status}</strong>
                  <p>{status.toUpperCase()} · {entry.actor.toUpperCase()}</p>
                  {entry.result.diff && <details className="action-diff-details"><summary>Ledger diff</summary><pre>{stringify(entry.result.diff)}</pre></details>}
                  <span>{formatDate(entry.created_at)}{entry.proposal_id ? ' · PROPOSAL ' + entry.proposal_id.slice(0, 8) : ''}</span>
                </div>
                {canUndo && <button className="action-undo-button" disabled={Boolean(busyId)} onClick={() => void undo(entry)}>Undo <Undo2 size={13} /></button>}
              </article>
            );
          })}
        </div>
      ) : <div className="action-empty">Every approved, rejected or undone action will appear here.</div>}
      {message && <p className="action-message" role="status">{message}</p>}
      <p className="action-privacy-note">High-risk actions always require an explicit hold. The Ledger cannot be edited or deleted through this interface. Undo creates a new compensating entry; it never erases history.</p>
    </section>
  );
}
