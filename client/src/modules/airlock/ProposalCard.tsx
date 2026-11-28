import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { HoldButton } from './HoldButton';
import { Ink } from '../../design/Ink';

export type AirlockProposal = {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  diff: Record<string, unknown>;
  risk: 'low'|'medium'|'high';
  status: 'pending'|'approved'|'rejected'|'undone'|'expired';
  created_at: string;
  reason_claim_id?: string|null;
};
const pretty = (value: unknown) => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
};
const verb = (kind: string) => kind.split(/[._-]/).filter(Boolean).slice(-2).join(' ') || 'Review change';
const riskLabel = (risk: string) => risk.charAt(0).toUpperCase()+risk.slice(1);
export function ProposalCard({ proposal, onApprove, onReject }: {
  proposal: AirlockProposal; onApprove: () => void; onReject: () => void;
}) {
  const reduced = useReducedMotion();
  const [exitMode,setExitMode] = useState<'ledger'|'flick'|null>(null);
  const before = proposal.diff.before ?? proposal.payload.before ?? { current: 'Current workspace state' };
  const after = proposal.diff.after ?? proposal.payload.after ?? proposal.diff;
  const reason = String(proposal.payload.reason || proposal.payload.description || 'A proposed change is waiting for your review.');
  const state = proposal.payload.reason_state === 'suspected' ? 'suspected' : 'observed';
  return <motion.article className="airlock-proposal-card" layout initial={reduced?false:{opacity:0,x:24,y:8}} animate={{opacity:1,x:0,y:0}} exit={reduced?{opacity:0}:exitMode==='ledger'?{opacity:0,x:220,y:260,scale:.2}:{opacity:0,x:180,rotate:12,scale:.9}} transition={{duration:reduced?0:.22}}>
    <header className="airlock-proposal-card__head"><div><span className="airlock-eyebrow">PROPOSED ACTION</span><h3>{verb(proposal.kind)}</h3></div><span className={'airlock-risk airlock-risk--'+proposal.risk}>{riskLabel(proposal.risk)} risk</span></header>
    <Ink state={state} source={String(proposal.payload.reason_source||'task data')} recordedAt={proposal.created_at} confidence={typeof proposal.payload.confidence==='number'?proposal.payload.confidence:undefined} className="airlock-reason">{reason}</Ink>
    <div className="airlock-diff" aria-label="Live before and after difference">
      <div><span>BEFORE</span><pre>{pretty(before)}</pre></div>
      <ArrowRight size={16} aria-hidden="true"/>
      <div><span>AFTER</span><pre>{pretty(after)}</pre></div>
    </div>
    <footer className="airlock-proposal-card__actions">
      <HoldButton ms={600} onComplete={()=>{setExitMode('ledger');onApprove();}}/>
      <button type="button" className="airlock-reject" onClick={()=>{setExitMode('flick');onReject();}} aria-label="Reject and dismiss proposal"><X size={15}/> Reject</button>
    </footer>
  </motion.article>;
}
