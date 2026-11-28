import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { BookOpenCheck, History, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { PageHeader } from '../../components/ui';
import { ProposalCard, type AirlockProposal } from './ProposalCard';
import './airlock.css';

type LedgerRow = {
  id:string; proposal_id:string|null; result:Record<string,unknown>;
  undo_payload:Record<string,unknown>; actor:'user'|'system'|'import'; created_at:string;
};
type Settings = Record<string,string>;
const pretty = (value:unknown) => typeof value==='string'?value:JSON.stringify(value??{},null,2);
const categoryFor = (proposal:AirlockProposal) => String(proposal.payload.category || (proposal.kind.includes('habit')?'habits':proposal.kind.includes('calendar')||proposal.kind.includes('schedule')?'schedule_blocks':'tasks'));
const rowHeight=92;

export function AirlockPage() {
  const client=useQueryClient();
  const [scrollTop,setScrollTop]=useState(0);
  const [ledgerHeight,setLedgerHeight]=useState(440);
  const [notice,setNotice]=useState('');
  const attemptedAutoApproval=useRef(new Set<string>());
  const proposals=useQuery({queryKey:['airlock','proposals'],queryFn:async()=>{
    const {data,error}=await (supabase as any).from('proposals').select('*').order('created_at',{ascending:false}).limit(200);
    if(error)throw error;return (data||[]) as AirlockProposal[];
  }});
  const ledger=useQuery({queryKey:['airlock','ledger'],queryFn:async()=>{
    const {data,error}=await (supabase as any).from('ledger').select('*').order('created_at',{ascending:false}).limit(500);
    if(error)throw error;return (data||[]) as LedgerRow[];
  }});
  const settings=useQuery({queryKey:['settings'],queryFn:async()=>{
    const response=await fetch('/api/settings');if(!response.ok)throw new Error('Could not load approval policy.');return response.json() as Promise<Settings>;
  }});
  const policies=useMemo(()=>{
    try {const value=JSON.parse(settings.data?.auto_approve_categories||'[]');return Array.isArray(value)?value as string[]:[];}catch{return [];}
  },[settings.data?.auto_approve_categories]);
  const approve=useMutation({
    mutationFn:async(proposal:AirlockProposal)=>{
      const {data,error}=await (supabase as any).rpc('apply_airlock_proposal',{p_proposal_id:proposal.id});
      if(error)throw error;return data;
    },
    onSuccess:()=>{setNotice('Approved. The change and its Ledger entry were committed together.');void client.invalidateQueries({queryKey:['airlock']});void client.invalidateQueries();},
    onError:error=>setNotice(error instanceof Error?error.message:'Approval failed. No change was applied.')
  });
  const reject=useMutation({
    mutationFn:async(proposal:AirlockProposal)=>{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user)throw new Error('Sign in again to reject this proposal.');
      const {error:ledgerError}=await (supabase as any).from('ledger').upsert({
        user_id:user.id,proposal_id:proposal.id,actor:'user',
        result:{status:'rejected',kind:proposal.kind,reason:'Rejected by user'},
        undo_payload:{},source_key:'airlock:reject:'+proposal.id
      },{onConflict:'user_id,source_key',ignoreDuplicates:true});
      if(ledgerError)throw ledgerError;
      const {error}=await (supabase as any).from('proposals').update({status:'rejected',decided_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',proposal.id).eq('status','pending');
      if(error)throw error;
    },
    onSuccess:()=>{setNotice('Proposal rejected and recorded in the Ledger.');void client.invalidateQueries({queryKey:['airlock']});},
    onError:error=>setNotice(error instanceof Error?error.message:'Rejection failed.')
  });
  const undo=useMutation({
    mutationFn:async(entry:LedgerRow)=>{
      const {data,error}=await (supabase as any).rpc('undo_airlock_entry',{p_ledger_id:entry.id});
      if(error)throw error;return data;
    },
    onSuccess:()=>{setNotice('Undo recorded as a new Ledger entry.');void client.invalidateQueries({queryKey:['airlock']});void client.invalidateQueries();},
    onError:error=>setNotice(error instanceof Error?error.message:'Undo failed. Newer changes may prevent restoring this item.')
  });

  useEffect(()=>{
    if(!policies.length||!proposals.data)return;
    for(const proposal of proposals.data){
      if(proposal.status==='pending'&&proposal.risk==='low'&&policies.includes(categoryFor(proposal))&&!approve.isPending&&!attemptedAutoApproval.current.has(proposal.id)){
        attemptedAutoApproval.current.add(proposal.id);
        approve.mutate(proposal);
        break;
      }
    }
  },[policies,proposals.data,approve.isPending]);

  const pending=(proposals.data||[]).filter(item=>item.status==='pending');
  const entries=ledger.data||[];
  const start=Math.max(0,Math.floor(scrollTop/rowHeight)-2);
  const visibleCount=Math.ceil(ledgerHeight/rowHeight)+4;
  const visible=entries.slice(start,start+visibleCount);
  const undone=new Set(entries.map(row=>String(row.result?.undo_of||'')));
  const canUndo=(entry:LedgerRow)=>Object.keys(entry.undo_payload||{}).length>0&&!undone.has(entry.id)&&entry.result?.status!=='undone';

  return <main className="airlock-page">
    <PageHeader eyebrow="REVIEW / COMMIT" title="Airlock" description="Nothing changes until you approve it. Every decision leaves an immutable trail."/>
    {notice&&<p className="airlock-notice" role="status">{notice}</p>}
    <div className="airlock-layout">
      <section className="airlock-queue">
        <header className="airlock-section-head"><div><span className="airlock-eyebrow">THE CHAMBER</span><h2>Awaiting your decision</h2></div><span className="airlock-count">{pending.length}</span></header>
        <AnimatePresence mode="popLayout">
          {pending.map(proposal=><ProposalCard key={proposal.id} proposal={proposal} onApprove={()=>approve.mutate(proposal)} onReject={()=>reject.mutate(proposal)}/>)}
        </AnimatePresence>
        {!pending.length&&<div className="airlock-empty"><ShieldCheck size={26}/><strong>All clear.</strong><p>New proposals will wait here for your review.</p></div>}
        {(proposals.isError||ledger.isError)&&<p className="airlock-error" role="alert">Could not load the Airlock. {String(proposals.error?.message||ledger.error?.message||'')}</p>}
      </section>
      <section className="airlock-ledger">
        <header className="airlock-section-head"><div><span className="airlock-eyebrow">APPEND-ONLY HISTORY</span><h2><History size={17}/> Ledger</h2></div><span className="airlock-count">{entries.length}</span></header>
        <div className="airlock-ledger__viewport" onScroll={event=>setScrollTop(event.currentTarget.scrollTop)} ref={node=>{if(node&&ledgerHeight!==node.clientHeight)setLedgerHeight(node.clientHeight);}} aria-label="Ledger history">
          <div style={{height:start*rowHeight,position:'relative'}}/>
          {visible.map(entry=><article className="airlock-ledger-row" key={entry.id}>
            <div className="airlock-ledger-row__meta"><strong>{String(entry.result?.status||'Recorded')}</strong><time>{new Date(entry.created_at).toLocaleString()}</time></div>
            <p>{String(entry.result?.kind||entry.result?.status||'Workspace action')} · proposed by {entry.actor==='system'?'Amstreem':'you'} · approved by {entry.actor==='user'?'you':'system'}</p>
            <pre>{pretty(entry.result?.diff||entry.result)}</pre>
            {canUndo(entry)&&<button type="button" className="airlock-undo" onClick={()=>undo.mutate(entry)} disabled={undo.isPending}><RotateCcw size={13}/> Undo</button>}
            {entry.result?.status==='undone'&&<span className="airlock-undone"><BookOpenCheck size={13}/> Restored by a later entry</span>}
          </article>)}
          <div style={{height:Math.max(0,(entries.length-start-visible.length)*rowHeight)}}/>
        </div>
        <p className="airlock-ledger__footnote">History is append-only. Undo adds a compensating entry; it never erases the original decision.</p>
      </section>
    </div>
  </main>;
}
