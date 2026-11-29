import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { HoldButton } from '../design/primitives';

type Proposal = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  diff: Record<string, unknown>;
  risk: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'rejected' | 'undone' | 'expired';
  created_at: string;
  decided_at: string | null;
  version: number;
};

type LedgerEntry = {
  id: string;
  proposal_id: string | null;
  result: Record<string, unknown>;
  undo_payload: Record<string, unknown>;
  actor: string;
  created_at: string;
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

export default function AirlockPanel({ userId }: { userId: string }) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const [proposalResult, ledgerResult] = await Promise.all([
      supabase.schema('public').from('proposals')
        .select('id,kind,payload,diff,risk,status,created_at,decided_at,version')
        .eq('status', 'pending').order('created_at', { ascending: false }),
      supabase.schema('public').from('ledger')
        .select('id,proposal_id,result,undo_payload,actor,created_at')
        .order('created_at', { ascending: false }).limit(30),
    ]);
    if (proposalResult.error || ledgerResult.error) {
      setError('Airlock could not load its review record. ' + (proposalResult.error || ledgerResult.error)?.message);
    } else {
      setProposals((proposalResult.data || []) as Proposal[]);
      setLedger((ledgerResult.data || []) as LedgerEntry[]);
      setError('');
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [userId]);

  const undoneIds = useMemo(() => new Set(
    ledger.map(entry => typeof entry.result.undo_of === 'string' ? entry.result.undo_of : '').filter(Boolean),
  ), [ledger]);

  const approve = async (proposal: Proposal) => {
    if (!supabase || busyId) return;
    setBusyId(proposal.id); setError(''); setMessage('');
    const { error: applyError } = await supabase.schema('public').rpc('apply_airlock_proposal', {
      p_proposal_id: proposal.id,
    });
    if (applyError) {
      setError('The proposal was not applied. ' + applyError.message);
    } else {
      setMessage('Approved. The change and its undo record are now in the ledger.');
    }
    await load();
    setBusyId('');
  };

  const reject = async (proposal: Proposal) => {
    if (!supabase || busyId) return;
    setBusyId(proposal.id); setError(''); setMessage('');
    const now = new Date().toISOString();
    const { error: rejectError } = await supabase.schema('public').from('proposals')
      .update({ status: 'rejected', decided_at: now, updated_at: now, version: proposal.version + 1 })
      .eq('id', proposal.id).eq('status', 'pending').select('id').single();
    if (rejectError) setError('The proposal could not be rejected. ' + rejectError.message);
    else setMessage('Rejected. The original workspace item was left unchanged.');
    await load();
    setBusyId('');
  };

  const undo = async (entry: LedgerEntry) => {
    if (!supabase || busyId || undoneIds.has(entry.id) || !Object.keys(entry.undo_payload || {}).length) return;
    setBusyId(entry.id); setError(''); setMessage('');
    const { error: undoError } = await supabase.schema('public').rpc('undo_airlock_entry', {
      p_ledger_id: entry.id,
    });
    if (undoError) setError('Undo was not applied. ' + undoError.message);
    else setMessage('Undo applied and recorded as a new ledger entry.');
    await load();
    setBusyId('');
  };

  return (
    <section className="airlock-panel">
      <div className="airlock-heading">
        <div><span className="kicker">THE AIRLOCK · HUMAN APPROVAL</span><h2>Nothing changes without your say.</h2><p>Review the exact before-and-after state. Approval writes through the authenticated Airlock function and records an undoable ledger entry.</p></div>
        <div className="airlock-shield"><ShieldCheck size={22}/></div>
      </div>
      <div className="airlock-queue-heading"><div><span className="kicker">PENDING PROPOSALS</span><h3>Waiting for your decision</h3></div><span>{proposals.length} PENDING</span></div>
      {loading ? <div className="airlock-empty">Loading proposals…</div> : proposals.length ? (
        <div className="airlock-proposals">
          {proposals.map(proposal => (
            <article className="airlock-proposal" key={proposal.id}>
              <div className="airlock-proposal-head">
                <div><strong>{proposal.kind.replace(/_/g, ' ')}</strong><span>Created {formatDate(proposal.created_at)}</span></div>
                <span className={'airlock-risk risk-' + proposal.risk}>{proposal.risk} risk</span>
              </div>
              <details className="airlock-diff" open>
                <summary>Inspect exact change</summary>
                <div className="airlock-diff-grid">
                  <div><span>BEFORE</span><pre>{pretty(proposal.payload.before ?? null)}</pre></div>
                  <div><span>AFTER</span><pre>{pretty(proposal.payload.after ?? null)}</pre></div>
                </div>
                <pre className="airlock-diff-summary">{pretty(proposal.diff)}</pre>
              </details>
              <div className="airlock-proposal-actions">
                <HoldButton disabled={Boolean(busyId)} onApprove={() => void approve(proposal)} label="Hold to approve & apply"/>
                <button type="button" disabled={Boolean(busyId)} onClick={() => void reject(proposal)}><X size={13}/> Reject</button>
              </div>
            </article>
          ))}
        </div>
      ) : <div className="airlock-empty"><CheckCircle2 size={18}/> Nothing is waiting for approval.</div>}

      <div className="airlock-queue-heading"><div><span className="kicker">APPROVAL HISTORY</span><h3>Immutable action ledger</h3></div><span>{ledger.length} RECENT</span></div>
      {ledger.length ? <div className="airlock-ledger">
        {ledger.map(entry => {
          const undone = undoneIds.has(entry.id);
          const canUndo = Object.keys(entry.undo_payload || {}).length > 0 && !undone && entry.result.status === 'approved';
          return <article className="airlock-ledger-row" key={entry.id}>
            <div className="airlock-ledger-icon">{undone ? <RotateCcw size={15}/> : <CheckCircle2 size={15}/>}</div>
            <div className="airlock-ledger-copy"><strong>{String(entry.result.kind || 'Workspace action').replace(/_/g, ' ')}</strong><span>{String(entry.result.status || 'recorded')} · {entry.actor} · {formatDate(entry.created_at)}</span><small>Ledger {entry.id.slice(0, 8)}</small></div>
            {canUndo ? <HoldButton disabled={Boolean(busyId)} onApprove={() => void undo(entry)} label="Hold to undo"/> : <span className="airlock-ledger-state">{undone ? 'UNDONE' : 'RECORDED'}</span>}
          </article>;
        })}
      </div> : <div className="airlock-empty"><Clock3 size={16}/> Approved changes will appear here.</div>}
      {error && <p className="airlock-feedback is-error" role="alert">{error}</p>}
      {message && <p className="airlock-feedback" role="status">{message}</p>}
    </section>
  );
}
