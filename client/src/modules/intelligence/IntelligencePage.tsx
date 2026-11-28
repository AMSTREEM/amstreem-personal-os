import { useMemo,useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { AnimatePresence,motion,useReducedMotion } from 'motion/react';
import { ArrowDownLeft,ArrowUpRight,GitBranch,GitFork,History,MessageCircle,Plus,Send,ShieldCheck,Sparkles,Split,Target } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { PageHeader } from '../../components/ui';
import { Ink,type InkState } from '../../design/Ink';
import { buildBranch,getBranches,getThreadPath,listContext,makeDecisionClaim,type ThreadNode } from './thread-model.mjs';
import './intelligence.css';

type ContextClaim={id:string;text:string;state:InkState;source:Record<string,unknown>;confidence:number|null;recorded_at:string};
type StoredNode=ThreadNode&{created_at:string;context?:ContextClaim[];metadata?:Record<string,unknown>};
const fmt=(value:string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const sourceName=(source:Record<string,unknown>)=>String(source.label||source.kind||'Memory');
const todayPlus30=()=>{const date=new Date();date.setDate(date.getDate()+30);return date.toISOString().slice(0,10);};
function WordFade({text}:{text:string}){
 const reduced=useReducedMotion();
 return <span className="intelligence-wordfade">{text.split(/(\s+)/).map((word,index)=>word.trim()?<span key={index} className={reduced?'':'intelligence-word'} style={reduced?undefined:{animationDelay:`${index*40}ms`}}>{word}</span>:word)}</span>;
}
export function IntelligencePage(){
 const queryClient=useQueryClient();
 const reduced=useReducedMotion();
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [newRoot,setNewRoot]=useState(false);
 const [question,setQuestion]=useState(()=>new URLSearchParams(window.location.search).get('why')||'');
 const [decisionOpen,setDecisionOpen]=useState(false);
 const [decision,setDecision]=useState('');
 const [selectedOption,setSelectedOption]=useState('Protect a daily focus block');
 const [reviewDate,setReviewDate]=useState(todayPlus30());
 const [error,setError]=useState('');
 const nodesQuery=useQuery({queryKey:['intelligence','thread'],staleTime:30000,queryFn:async()=>{
  const {data,error}=await (supabase as any).from('intelligence_thread_nodes').select('id,parent_id,role,content,context,metadata,created_at').order('created_at',{ascending:true});
  if(error)throw error;return (data||[]) as StoredNode[];
 }});
 const nodes=nodesQuery.data||[];
 const activeId=newRoot?null:(selectedId&&nodes.some(n=>n.id===selectedId)?selectedId:nodes.at(-1)?.id||null);
 const path=useMemo(()=>activeId?getThreadPath(nodes,activeId):[],[nodes,activeId]);
 const branchCount=(id:string)=>getBranches(nodes,id).length;
 const ask=useMutation({mutationFn:async()=>{
  const prompt=question.trim();if(!prompt)throw new Error('Write a question first.');
  const parent=activeId;
  const userId=crypto.randomUUID(),assistantId=crypto.randomUUID();
  const userNode:StoredNode={id:userId,parent_id:parent,role:'user',content:prompt,context:[],created_at:new Date().toISOString()};
  const {data,error:invokeError}=await supabase.functions.invoke('intelligence-mock',{body:{question:prompt}});
  if(invokeError)throw invokeError;
  if(!data||!Array.isArray(data.claims)||typeof data.reply!=='string'||!Array.isArray(data.used_claim_ids))throw new Error('The mock Intelligence function returned an invalid response.');
  if(data.used_claim_ids.length!==data.claims.length||data.claims.some((claim:ContextClaim)=>!data.used_claim_ids.includes(claim.id)))throw new Error('Context manifest mismatch: refusing to omit a memory used by the reply.');
  const contexts=listContext(data.claims as ContextClaim[]);
  const assistantNode:StoredNode={id:assistantId,parent_id:userId,role:'assistant',content:data.reply,context:contexts,created_at:new Date().toISOString(),metadata:{mode:data.mode||'mock',used_claim_ids:data.used_claim_ids||[]}};
  buildBranch(nodes,parent,userNode,assistantNode);
  const {error:insertUser}=await (supabase as any).from('intelligence_thread_nodes').insert({id:userId,parent_id:parent,role:'user',content:prompt,context:[],metadata:{forked_from:parent}});
  if(insertUser)throw insertUser;
  const {error:insertAssistant}=await (supabase as any).from('intelligence_thread_nodes').insert({id:assistantId,parent_id:userId,role:'assistant',content:data.reply,context:contexts,metadata:{mode:data.mode||'mock',used_claim_ids:data.used_claim_ids||[]}});
  if(insertAssistant)throw insertAssistant;
  return {assistantId};
 },onSuccess:async(result)=>{setQuestion('');setSelectedId(result.assistantId);setNewRoot(false);setError('');await queryClient.invalidateQueries({queryKey:['intelligence','thread']});},onError:(e)=>setError(e instanceof Error?e.message:'Could not send question.')});
 const record=useMutation({mutationFn:async()=>{
  const claim=makeDecisionClaim(decision,reviewDate);
  const {data,error}=await (supabase as any).rpc('record_intelligence_decision',{p_text:claim.text,p_review_after:claim.review_after,p_parent_id:activeId});
  if(error)throw error;
  return data;
 },onSuccess:async(data)=>{setDecisionOpen(false);setDecision('');setSelectedId(data?.thread_node_id||activeId);setNewRoot(false);setError('');await queryClient.invalidateQueries({queryKey:['intelligence','thread']});await queryClient.invalidateQueries({queryKey:['my-world','history']});},onError:e=>setError(e instanceof Error?e.message:'Could not record decision.')});
 const forkFrom=(node:StoredNode)=>{setNewRoot(false);setSelectedId(node.id);setQuestion('');setError('');document.getElementById('intelligence-question')?.focus();};
 if(nodesQuery.isLoading)return <div className="intelligence-page"><div className="intelligence-loading">Reconnecting your threads…</div></div>;
 if(nodesQuery.error)return <div className="intelligence-page"><p role="alert" className="intelligence-error">{nodesQuery.error instanceof Error?nodesQuery.error.message:'Could not load thread history.'}</p></div>;
 return <div className="intelligence-page">
  <PageHeader eyebrow="INTELLIGENCE / THINKING SPACE" title="Intelligence" description="Explore a thought. Follow a branch. Keep every path."/>
  <div className="intelligence-workspace">
   <aside className="intelligence-branches" aria-label="Thread history">
    <div className="intelligence-panel-title"><span><GitBranch size={14}/> THREAD HISTORY</span><span>{nodes.length} nodes</span></div>
    <div className="intelligence-branch-list">
     {nodes.map(node=><button key={node.id} type="button" onClick={()=>{setNewRoot(false);setSelectedId(node.id);}} className={'intelligence-branch-item'+(path.some(p=>p.id===node.id)?' is-current':'')}>
      <span className="intelligence-branch-dot"/><span><b>{node.role}</b> · {node.content}</span><small>{fmt(node.created_at)}</small>
     </button>)}
     {!nodes.length&&<div className="intelligence-branch-empty"><Sparkles size={17}/><p>Your first question starts a new thread.</p></div>}
    </div>
    <button type="button" className="intelligence-new-thread" onClick={()=>{setNewRoot(true);setSelectedId(null);setQuestion('');}}><Plus size={14}/> New root question</button>
   </aside>
   <section className="intelligence-thread" aria-label="Branching conversation">
    <div className="intelligence-panel-title"><span><MessageCircle size={14}/> ACTIVE THREAD</span><span>{path.length} nodes in path</span></div>
    <div className="intelligence-canvas">
     <AnimatePresence initial={false}>
      {path.map((node,index)=>{
       const isAssistant=node.role==='assistant';
       const contexts=(node.context||[]) as ContextClaim[];
       const children=getBranches(nodes,node.id);
       return <motion.article key={node.id} layout initial={reduced?false:{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.18}} className={'intelligence-node intelligence-node--'+node.role}>
        <div className="intelligence-node__rail"><span className="intelligence-node__dot"/>{index<path.length-1&&<span className="intelligence-node__line"/>}</div>
        <div className="intelligence-node__content">
         <div className="intelligence-node__meta"><span>{node.role==='user'?'YOU':node.role==='decision'?'RECORDED DECISION':'AMSTREEM'}</span><time>{fmt(node.created_at)}</time>{node.metadata?.mode==='mock'&&<em>MOCK INTELLIGENCE</em>}</div>
         <div className="intelligence-node__text">{isAssistant?<WordFade text={node.content}/>:node.content}</div>
         {node.role==='decision'&&<div className="intelligence-decision-record"><ShieldCheck size={14}/> Confirmed in My World · Review {String(node.metadata?.review_after||'scheduled').slice(0,10)}</div>}
         {isAssistant&&contexts.length>0&&<div className="intelligence-context">
          <div className="intelligence-context__title">Context Used <span>{contexts.length} memories</span></div>
          <div className="intelligence-context__chips">{contexts.map(claim=><div className="intelligence-context-chip" key={claim.id}><Ink state={claim.state} source={sourceName(claim.source)} recordedAt={claim.recorded_at} confidence={claim.confidence??undefined}>{claim.text}</Ink><small>{sourceName(claim.source)}</small></div>)}</div>
         </div>}
         <div className="intelligence-node__actions"><button type="button" onClick={()=>forkFrom(node)}><GitFork size={13}/> Fork from here</button>{children.length>0&&<span><Split size={12}/> {children.length} {children.length===1?'branch':'branches'}</span>}</div>
        </div>
       </motion.article>;
      })}
     </AnimatePresence>
     {!path.length&&<div className="intelligence-welcome"><div className="intelligence-welcome__orb"><Sparkles size={24}/></div><h2>Think out loud.</h2><p>Ask a question. Your original path stays intact whenever you fork into a new direction.</p><div className="intelligence-prompts">{['Help me think through my priorities','What trade-offs am I missing?','Compare two possible approaches'].map(prompt=><button key={prompt} type="button" onClick={()=>setQuestion(prompt)}>{prompt}<ArrowUpRight size={13}/></button>)}</div></div>}
    </div>
    <form className="intelligence-composer" onSubmit={e=>{e.preventDefault();ask.mutate();}}>
     {activeId&&<div className="intelligence-fork-note"><GitFork size={12}/> New branch from selected node <button type="button" onClick={()=>{setNewRoot(true);setSelectedId(null);}}>Clear parent</button></div>}
     <textarea id="intelligence-question" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask anything. Follow a thread wherever it leads…" rows={3} maxLength={4000}/>
     <div className="intelligence-composer__footer"><span>Enter to send · Shift + Enter for a new line</span><button type="submit" disabled={!question.trim()||ask.isPending}><Send size={14}/>{ask.isPending?'Thinking…':'Send question'}</button></div>
    </form>
   </section>
   <aside className="intelligence-decision-panel">
    <div className="intelligence-panel-title"><span><Target size={14}/> DECISION FRAME</span><span>OPTION MATRIX</span></div>
    <div className="intelligence-decision-intro"><h3>Make the trade-offs visible.</h3><p>Compare paths against the things that matter, then record what you choose.</p></div>
    <div className="intelligence-matrix-wrap"><table className="intelligence-matrix"><thead><tr><th>CRITERIA</th><th><button type="button" aria-pressed={selectedOption==='Protect a daily focus block'} onClick={()=>setSelectedOption('Protect a daily focus block')}>FOCUS BLOCK</button></th><th><button type="button" aria-pressed={selectedOption==='Keep the plan flexible'} onClick={()=>setSelectedOption('Keep the plan flexible')}>FLEXIBLE</button></th><th><button type="button" aria-pressed={selectedOption==='Defer new commitments'} onClick={()=>setSelectedOption('Defer new commitments')}>DEFER</button></th></tr></thead><tbody>
     <tr><th>Protects focus</th><td><Ink state="observed">High</Ink></td><td><Ink state="known">Medium</Ink></td><td><Ink state="known">High</Ink></td></tr>
     <tr><th>Flexibility</th><td><Ink state="known">Medium</Ink></td><td><Ink state="observed">High</Ink></td><td><Ink state="known">High</Ink></td></tr>
     <tr><th>Setup effort</th><td><Ink state="known">Low</Ink></td><td><Ink state="known">Low</Ink></td><td><Ink state="recommended">Lowest</Ink></td></tr>
    </tbody></table></div>
    <div className="intelligence-decision-legend"><span><i className="is-confirmed"/> Confirmed</span><span><i className="is-known"/> Known</span><span><i className="is-observed"/> Observed</span><span><i className="is-recommended"/> Recommended</span></div>
    <button type="button" className="intelligence-record-open" onClick={()=>{setDecision(selectedOption);setDecisionOpen(true);}}><ShieldCheck size={15}/> Record decision</button>
    <p className="intelligence-decision-footnote">Recording writes a user-confirmed decision to My World with its review date.</p>
   </aside>
  </div>
  {decisionOpen&&<div className="intelligence-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setDecisionOpen(false);}}>
   <section className="intelligence-decision-modal" role="dialog" aria-modal="true" aria-labelledby="intelligence-decision-title">
    <div className="intelligence-panel-title"><span><ShieldCheck size={14}/> MY WORLD / CONFIRMATION</span><button type="button" onClick={()=>setDecisionOpen(false)} aria-label="Close decision frame">×</button></div>
    <h2 id="intelligence-decision-title">Record your decision</h2><p>This is recorded as your confirmed choice, not an AI assumption.</p>
    <label htmlFor="decision-text">Decision</label><textarea id="decision-text" value={decision} onChange={e=>setDecision(e.target.value)} rows={3} maxLength={4000} placeholder="I have decided to…"/>
    <label htmlFor="decision-review">Review this decision on</label><input id="decision-review" type="date" min={new Date().toISOString().slice(0,10)} value={reviewDate} onChange={e=>setReviewDate(e.target.value)}/>
    {error&&<p className="intelligence-error" role="alert">{error}</p>}
    <div className="intelligence-modal-actions"><button type="button" onClick={()=>setDecisionOpen(false)}>Cancel</button><button type="button" disabled={!decision.trim()||!reviewDate||record.isPending} onClick={()=>record.mutate()}><ShieldCheck size={14}/>{record.isPending?'Recording…':'Confirm & record'}</button></div>
   </section>
  </div>}
  {error&&!decisionOpen&&<p className="intelligence-error" role="alert">{error}</p>}
 </div>;
}
