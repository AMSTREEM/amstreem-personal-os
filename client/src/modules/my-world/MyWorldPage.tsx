import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarClock, Clock3, GitCompareArrows, History, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { PageHeader } from '../../components/ui';
import { Ink } from '../../design/Ink';
import { buildDensityTicks, claimsAt, diffClaims, getMemoryChanges, type MemoryClaim } from './history.mjs';
import './my-world.css';

const DAY=24*60*60*1000;
const formatDate=(value:string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(value));
const sourceLabel=(source:Record<string,unknown>)=>String(source.label||source.kind||source.source_table||source.type||'User memory');

export function MyWorldPage() {
  const queryClient=useQueryClient();
  const reduced=useReducedMotion();
  const [index,setIndex]=useState(-1);
  const [diffMode,setDiffMode]=useState(false);
  const history=useQuery({queryKey:['my-world','history'],staleTime:5*60*1000,gcTime:30*60*1000,queryFn:async()=>{
    const now=new Date().toISOString();
    const [asOf,all]=await Promise.all([
      (supabase as any).rpc('claims_as_of',{p_at:now}),
      (supabase as any).from('claims').select('id,user_id,entity_id,text,state,source,confidence,valid_from,valid_to,recorded_at,review_after,superseded_by').is('deleted_at',null).order('recorded_at',{ascending:true})
    ]);
    if(asOf.error)throw asOf.error;
    if(all.error)throw all.error;
    return {initial:(asOf.data||[]) as MemoryClaim[],claims:(all.data||[]) as MemoryClaim[]};
  }});
  const claims=history.data?.claims||[];
  const changes=useMemo(()=>getMemoryChanges(claims),[claims]);
  const activeIndex=index<0?Math.max(0,changes.length-1):Math.min(index,Math.max(0,changes.length-1));
  const selectedAt=changes[activeIndex]||new Date().toISOString();
  const visible=useMemo(()=>claimsAt(claims,selectedAt),[claims,selectedAt]);
  const baselineAt=changes[Math.max(0,activeIndex-1)]||selectedAt;
  const baseline=useMemo(()=>claimsAt(claims,baselineAt),[claims,baselineAt]);
  const diff=useMemo(()=>diffClaims(baseline,visible),[baseline,visible]);
  const ticks=useMemo(()=>buildDensityTicks(claims,changes),[claims,changes]);
  const current=!changes.length||activeIndex===changes.length-1;
  const displayed=diffMode?[...diff.added,...diff.removed]:visible;
  const successorById=useMemo(()=>new Map(claims.map(claim=>[claim.id,claim])),[claims]);
  const stillTrue=useMutation({mutationFn:async(claim:MemoryClaim)=>{
    if(claim.state!=='confirmed'){
      const {error}=await (supabase as any).rpc('confirm_claim',{p_claim_id:claim.id});
      if(error)throw error;
    }
    const {data:prior,error:readError}=await (supabase as any).from('claims').select('superseded_by').eq('id',claim.id).single();
    if(readError)throw readError;
    const targetId=prior?.superseded_by||claim.id;
    const {error}=await (supabase as any).from('claims').update({review_after:new Date(Date.now()+90*DAY).toISOString()}).eq('id',targetId);
    if(error)throw error;
  },onSuccess:()=>{void queryClient.invalidateQueries({queryKey:['my-world','history']});}});
  const move=(next:number)=>setIndex(Math.max(0,Math.min(changes.length-1,next)));
  const onScrubberKey=(event:KeyboardEvent<HTMLInputElement>)=>{
    if(event.key==='ArrowLeft'){event.preventDefault();move(activeIndex-1);}
    if(event.key==='ArrowRight'){event.preventDefault();move(activeIndex+1);}
    if(event.key==='Home'){event.preventDefault();move(0);}
    if(event.key==='End'){event.preventDefault();move(changes.length-1);}
  };
  if(history.isLoading)return <div className="my-world-page"><div className="my-world-loading">Gathering your history…</div></div>;
  if(history.error)return <div className="my-world-page"><p className="my-world-error">{history.error instanceof Error?history.error.message:'Could not load memory history.'}</p></div>;
  return <div className="my-world-page">
    <PageHeader eyebrow="MEMORY / REWIND" title="My World" description="What Amstreem knew, and when it knew it."/>
    <div className="my-world-topline"><div><span className="my-world-kicker">YOUR MEMORY</span><h2>{current?'As you are now':`As of ${formatDate(selectedAt)}`}</h2><p>{visible.length} {visible.length===1?'memory':'memories'} in this view</p></div><div className="my-world-mode"><button type="button" className={diffMode?'is-active':''} aria-pressed={diffMode} onClick={()=>setDiffMode(v=>!v)}><GitCompareArrows size={15}/>{diffMode?'Diff on':'Diff mode'}</button></div></div>
    {diffMode&&<div className="my-world-diff-summary"><span><i className="my-world-dot my-world-dot--added"/> {diff.added.length} added</span><span><i className="my-world-dot my-world-dot--removed"/> {diff.removed.length} replaced / removed</span><small>Comparing {formatDate(baselineAt)} → {formatDate(selectedAt)}</small></div>}
    <section className="my-world-grid" aria-live="polite" aria-label="Memory cards">
      <AnimatePresence mode="popLayout" initial={false}>
        {displayed.map(claim=>{
          const stale=!!claim.review_after&&new Date(claim.review_after).getTime()<Date.now();
          const removed=diffMode&&diff.removed.some(item=>item.id===claim.id);
          const successor=claim.superseded_by?successorById.get(claim.superseded_by):undefined;
          return <motion.article key={claim.id} layout initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={reduced?undefined:{opacity:0,y:-6}} transition={{duration:reduced?0:.16}} className={'memory-card'+(stale?' memory-card--patina':'')+(removed?' memory-card--removed':'')}>
            <div className="memory-card__head"><span className="memory-card__kind">{sourceLabel(claim.source)}</span><span className="memory-card__date">{formatDate(claim.valid_from)}</span></div>
            <div className="memory-card__body"><Ink state={claim.state} source={sourceLabel(claim.source)} recordedAt={claim.recorded_at} confidence={claim.confidence??undefined}>{claim.text}</Ink></div>
            {successor&&<div className="memory-card__successor"><span className="memory-card__thread"/>Replaced by <strong>{successor.text}</strong></div>}
            {removed&&<span className="memory-card__diff-label">REPLACED / REMOVED</span>}
            {diffMode&&!removed&&<span className="memory-card__diff-label memory-card__diff-label--added">ADDED</span>}
            {stale&&<div className="memory-card__review"><span><Clock3 size={13}/> Review overdue</span><button type="button" onClick={()=>stillTrue.mutate(claim)} disabled={stillTrue.isPending}>Still true?</button></div>}
          </motion.article>;
        })}
      </AnimatePresence>
      {!displayed.length&&<div className="my-world-empty"><Sparkles size={20}/><strong>No memories at this point in time</strong><p>Move the timeline forward to see when they entered your world.</p></div>}
    </section>
    <section className="memory-rewind" aria-label="Memory timeline">
      <div className="memory-rewind__head"><span><History size={14}/> MEMORY REWIND</span><span>{changes.length} change points · 2 year window</span></div>
      <div className="memory-rewind__ticks" aria-hidden="true">{ticks.map((tick,i)=><span key={tick.date+'-'+i} style={{height:tick.height}}/>)}</div>
      <input className="memory-rewind__range" type="range" min={0} max={Math.max(0,changes.length-1)} step={1} value={activeIndex} onChange={event=>setIndex(Number(event.target.value))} onKeyDown={onScrubberKey} aria-label="Memory timeline, use left and right arrows to step through changes" aria-valuetext={formatDate(selectedAt)}/>
      <div className="memory-rewind__labels"><span>{changes.length?formatDate(changes[0]):'No history yet'}</span><strong>{formatDate(selectedAt)}</strong><span>{changes.length?formatDate(changes[changes.length-1]):'Now'}</span></div>
      <div className="memory-rewind__controls"><button type="button" onClick={()=>move(activeIndex-1)} disabled={activeIndex===0}><ArrowLeft size={14}/> Previous change</button><button type="button" onClick={()=>move(activeIndex+1)} disabled={current}>Next change <ArrowRight size={14}/></button><button type="button" className="memory-rewind__now" onClick={()=>setIndex(-1)} disabled={current}><CalendarClock size={14}/> Now</button></div>
    </section>
    {stillTrue.isError&&<p className="my-world-error" role="alert">{stillTrue.error instanceof Error?stillTrue.error.message:'Could not update review date.'}</p>}
  </div>;
}
