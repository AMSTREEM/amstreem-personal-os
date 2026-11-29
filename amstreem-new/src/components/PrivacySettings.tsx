import { useEffect, useState } from 'react';
import { Download, FileJson, LockKeyhole, ShieldCheck, Sparkles, Pencil, Trash2, Check, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AppearanceSettings from './AppearanceSettings';

type Claim = {
  id: string;
  text: string;
  state: string;
  source: Record<string, unknown> | null;
  recorded_at: string | null;
  created_at: string;
  confidence: number | null;
};

const publicTables = ['entities', 'edges', 'claims', 'proposals', 'ledger', 'user_settings', 'intelligence_thread_nodes'] as const;
const privateTables = ['life_items', 'memories'] as const;

async function readAll(query: any) {
  const rows: unknown[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await query.range(from, from + 999);
    if (error) throw new Error(error.message || 'A data table could not be exported.');
    const page = data || [];
    rows.push(...page);
    if (page.length < 1000) return rows;
    from += 1000;
  }
}

export default function PrivacySettings({ userId, email }: { userId: string; email?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [claims, setClaims] = useState<Claim[]>([]);
  const [claimsBusy, setClaimsBusy] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [claimMessage, setClaimMessage] = useState('');

  const refreshClaims = async () => {
    if (!supabase) { setClaimsBusy(false); return; }
    setClaimsBusy(true);
    const { data, error } = await supabase.schema('public').from('claims')
      .select('id,text,state,source,recorded_at,created_at,confidence')
      .eq('user_id', userId).is('deleted_at', null)
      .order('recorded_at', { ascending: false });
    if (error) setClaimMessage('Claims could not be loaded. Your account data has not changed.');
    else setClaims((data || []) as Claim[]);
    setClaimsBusy(false);
  };

  useEffect(() => { void refreshClaims(); }, [userId]);

  const saveClaim = async (claimId: string) => {
    const value = draft.trim();
    if (!supabase || !value || value.length > 4000) return;
    const { error } = await supabase.schema('public').from('claims').update({ text: value, updated_at: new Date().toISOString() }).eq('id', claimId).eq('user_id', userId);
    if (error) { setClaimMessage('Correction failed. The original claim is unchanged.'); return; }
    setClaims(current => current.map(claim => claim.id === claimId ? { ...claim, text: value } : claim));
    setEditingId(null); setDraft(''); setClaimMessage('Claim corrected.');
  };

  const deleteClaim = async (claimId: string) => {
    if (!supabase || !window.confirm('Delete this claim from your account? This cannot be undone.')) return;
    const { error } = await supabase.schema('public').from('claims').delete().eq('id', claimId).eq('user_id', userId);
    if (error) { setClaimMessage('Delete failed. The claim remains unchanged.'); return; }
    setClaims(current => current.filter(claim => claim.id !== claimId));
    setClaimMessage('Claim deleted from your account.');
  };

  const exportAllData = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    setMessage('Preparing your account export…');
    try {
      const cloudData: Record<string, unknown[]> = {};
      for (const table of publicTables) {
        cloudData['public.' + table] = await readAll(supabase.schema('public').from(table).select('*').eq('user_id', userId).order('created_at', { ascending: true }));
      }
      for (const table of privateTables) {
        cloudData['amstreem.' + table] = await readAll(supabase.from(table).select('*').eq('user_id', userId).order('created_at', { ascending: true }));
      }

      let browserLocalCaptures: unknown[] = [];
      let localCaptureWarning: string | null = null;
      try {
        const saved = window.localStorage.getItem('amstreem.captures.v1');
        const parsed: unknown = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed)) browserLocalCaptures = parsed;
      } catch { localCaptureWarning = 'Browser-local captures could not be parsed.'; }

      const payload = {
        format: 'amstreem-account-export',
        formatVersion: 2,
        exportedAt: new Date().toISOString(),
        account: { userId, email: email || null },
        note: 'Cloud rows are limited to data visible to this signed-in account under row-level security. This export does not change account data.',
        cloudData,
        browserLocalCaptures,
        localCaptureWarning,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'amstreem-account-export-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setMessage('Your account export is ready. Keep the file somewhere private.');
    } catch (error) {
      setMessage(error instanceof Error ? 'Export stopped: ' + error.message : 'Export failed. No partial file was downloaded.');
    } finally { setBusy(false); }
  };

  return <section className="privacy-settings">
    <AppearanceSettings userId={userId}/>
    <div className="privacy-intro">
      <span className="kicker"><ShieldCheck size={12}/> CONTROL YOUR SPACE</span>
      <h2>Your data. <em>Your decision.</em></h2>
      <p>Review the information Amstreem has recorded, correct or remove claims, and take a copy of your account data.</p>
    </div>

    <article className="privacy-card">
      <div className="privacy-card-icon"><FileJson size={18}/></div>
      <div className="privacy-card-copy">
        <span>PORTABILITY</span><h3>Download your account data</h3>
        <p>Includes your entities, relationships, claims, proposals, ledger, settings, life items, memories and browser-local captures. Large tables are read in pages; the download is created only if every cloud table succeeds.</p>
        <button className="privacy-action" onClick={() => void exportAllData()} disabled={busy}><Download size={14}/>{busy ? 'Preparing export…' : 'Download all my data'}</button>
        {message && <p className="privacy-message" role="status">{message}</p>}
      </div>
    </article>

    <article className="privacy-card claim-audit-card">
      <div className="privacy-card-icon"><ShieldCheck size={18}/></div>
      <div className="privacy-card-copy">
        <span>MEMORY AUDIT</span><h3>Claims about your world</h3>
        <p>These are the claims currently recorded for your account. Check their wording and provenance. Correcting a claim updates its text; deleting removes it from your account.</p>
        {claimsBusy ? <p role="status">Loading your claims…</p> : claims.length === 0 ? <p>No claims are currently recorded.</p> : <div className="claim-audit-list">
          {claims.map(claim => <article className="claim-audit-item" key={claim.id}>
            <div className="claim-audit-meta"><span>{claim.state.toUpperCase()}</span><span>{new Date(claim.recorded_at || claim.created_at).toLocaleDateString()}</span>{claim.confidence !== null && <span>{Math.round(claim.confidence * 100)}% confidence</span>}</div>
            {editingId === claim.id ? <><textarea rows={3} maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)}/><div className="claim-audit-actions"><button onClick={() => void saveClaim(claim.id)} disabled={!draft.trim()}><Check size={13}/> Save correction</button><button onClick={() => { setEditingId(null); setDraft(''); }}><X size={13}/> Cancel</button></div></> : <><p>{claim.text}</p><details><summary>Source and provenance</summary><pre>{JSON.stringify(claim.source || {}, null, 2)}</pre></details><div className="claim-audit-actions"><button onClick={() => { setEditingId(claim.id); setDraft(claim.text); }}><Pencil size={13}/> Correct</button><button onClick={() => void deleteClaim(claim.id)}><Trash2 size={13}/> Delete</button></div></>}
          </article>)}
        </div>}
        {claimMessage && <p className="privacy-message" role="status">{claimMessage}</p>}
      </div>
    </article>

    <article className="privacy-card">
      <div className="privacy-card-icon"><LockKeyhole size={18}/></div>
      <div className="privacy-card-copy">
        <span>ACCOUNT ACCESS</span><h3>Private by account ownership</h3>
        <p>Staging row-level security policies restrict claims, entities, relationships, proposals, ledger entries, memories and life items to the signed-in account. Infrastructure operators may still have technical access to hosted data.</p>
        <small>Signed-in account: {email || 'Email unavailable'}</small>
      </div>
    </article>

    <article className="privacy-card">
      <div className="privacy-card-icon"><Sparkles size={18}/></div>
      <div className="privacy-card-copy">
        <span>INTELLIGENCE</span><h3>AI connection is not active yet</h3>
        <p>The conversation interface is prepared, but live AI responses remain disabled until a provider is connected. Your saved context is not currently sent to an AI provider by the disabled endpoint.</p>
      </div>
    </article>
    <p className="privacy-footnote">An export creates a copy; it does not delete or change your account. Downloaded files may contain personal information, so store them carefully.</p>
  </section>;
}
