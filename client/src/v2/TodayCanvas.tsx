import { useMemo,useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { useSearchParams,useNavigate } from 'react-router-dom';
import { api,json } from '../lib/api';
import { useAtlasSettings,useAtlasTasks,useAtlasHabits,todayKey } from './atlasData';
import type { AtlasTask,AtlasHabit } from './atlasData';
import { UnifiedWorkPanel } from './UnifiedWorkPanel';
import { HabitMasteryPanel } from './HabitMasteryPanel';
import { ExpenseInstrument } from './ExpenseInstrument';
import { FlashcardStudio } from './FlashcardStudio';
import { StudentWorkspace } from './StudentWorkspace';
import { EvolutionInstrument } from './EvolutionInstrument';
import { ArrowUpRight,Check,ChevronRight,Focus,Plus,Share2,Sunrise,Target,X } from 'lucide-react';
type Prayer={prayer:string;completed:number};type Faith={activity:string;completed:number};
export function TodayCanvas(){
 const client=useQueryClient(),navigate=useNavigate(),[params]=useSearchParams(),settings=useAtlasSettings(),tasks=useAtlasTasks(),habits=useAtlasHabits(),date=todayKey();
 const religion=(settings.data?.religion||settings.data?.faith_tradition||'none').toLowerCase();
 const mode=(settings.data?.workspace_mode||'life-planner').toLowerCase();
 const review=useQuery({queryKey:['reviews','daily'],queryFn:()=>api<any[]>('/reviews?period=daily')});
 const deen=useQuery({queryKey:['deen',date],queryFn:()=>api<{prayers:Prayer[]}>('/deen/summary?date='+date),enabled:religion==='islam'});
 const faith=useQuery({queryKey:['faith',date],queryFn:()=>api<Faith[]>('/faith?date='+date),enabled:religion==='christianity'});
 const sessions=useQuery({queryKey:['sessions'],queryFn:()=>api<any[]>('/sessions')});
 const [capture,setCapture]=useState(params.get('capture')||''),[intention,setIntention]=useState(''),[reflection,setReflection]=useState(''),[drawer,setDrawer]=useState(true),[proof,setProof]=useState(false);
 const taskRows=(tasks.data||[]).filter(t=>!t.done&&!t.parent_task_id).slice(0,3),habitRows=habits.data||[];
 const prayers=deen.data?.prayers||[],faithRows=faith.data||[];
 const allCount=(tasks.data||[]).filter(t=>!t.parent_task_id).length+habitRows.length+(religion==='islam'?5:religion==='christianity'?faithRows.length:0);
 const completeCount=(tasks.data||[]).filter(t=>!t.parent_task_id&&!!t.done).length+habitRows.filter(h=>!!(h.completed||h.done)).length+(religion==='islam'?prayers.filter(p=>!!p.completed).length:faithRows.filter(p=>!!p.completed).length);
 const momentum=allCount?Math.round(completeCount/allCount*100):0;
 const saveTask=useMutation({mutationFn:(title:string)=>api('/tasks',json('POST',{title,category:'Personal',due_date:date})),onSuccess:()=>{setCapture('');client.invalidateQueries({queryKey:['tasks']})}});
 const toggleTask=useMutation({mutationFn:(t:AtlasTask)=>api('/tasks/'+t.id,json('PATCH',{done:!t.done})),onSuccess:()=>client.invalidateQueries({queryKey:['tasks']})});
 const toggleHabit=useMutation({mutationFn:(h:AtlasHabit)=>api('/habits/'+h.id+'/toggle',json('POST',{date})),onSuccess:()=>{client.invalidateQueries({queryKey:['habits']});client.invalidateQueries({queryKey:['self-control']})}});
 const togglePrayer=useMutation({mutationFn:(p:Prayer)=>api('/deen/prayer',json('PATCH',{date,prayer:p.prayer,completed:!p.completed})),onSuccess:()=>client.invalidateQueries({queryKey:['deen',date]})});
 const toggleFaith=useMutation({mutationFn:(p:Faith)=>api('/faith',json('PATCH',{date,activity:p.activity,completed:!p.completed})),onSuccess:()=>client.invalidateQueries({queryKey:['faith',date]})});
 const saveReview=useMutation({mutationFn:()=>api('/reviews',json('POST',{intention,wins:reflection,shutdown_complete:reflection.trim()?1:0})),onSuccess:()=>client.invalidateQueries({queryKey:['reviews','daily']})});
 const focusMinutes=(sessions.data||[]).filter(s=>s.session_date===date&&s.session_kind!=='break').reduce((n,s)=>n+Number(s.minutes||0),0);
 const share=async()=>{const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=600;const c=canvas.getContext('2d');if(!c)return;c.fillStyle='#11131a';c.fillRect(0,0,1000,600);c.fillStyle='#c8a96b';c.font='600 26px sans-serif';c.fillText('AMSTREEM ATLAS · DAILY PROOF',64,86);c.fillStyle='#fff';c.font='700 100px sans-serif';c.fillText(momentum+'%',64,230);c.font='24px sans-serif';c.fillText('DAILY MOMENTUM',68,275);c.fillText(focusMinutes+' focus minutes',68,360);c.fillText('A private day, moved forward.',68,450);canvas.toBlob(async blob=>{if(!blob)return;try{const file=new File([blob],'atlas-daily-proof.png',{type:'image/png'});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'My Atlas daily proof'});else await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);}catch{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='atlas-daily-proof.png';a.click();URL.revokeObjectURL(a.href)}},'image/png')};
 const points=useMemo(()=>[{label:'Priorities',value:taskRows.length,kind:'task'},...habitRows.slice(0,2).map(h=>({label:h.title||h.name||'Habit',value:1,kind:'habit'})),...(religion==='islam'?[{label:'Salah rhythm',value:5-prayers.filter(p=>p.completed).length,kind:'faith'}]:religion==='christianity'?[{label:'Faith practice',value:faithRows.filter(p=>!p.completed).length,kind:'faith'}]:[{label:'Daily rhythm',value:3,kind:'faith'}])],[taskRows,habitRows,religion,prayers,faithRows]);
 return <section className="atlas-v2-today">
  <div className="atlas-v2-canvas-grid" aria-hidden="true"/>
  <div className="atlas-v2-canvas-heading"><div><span className="atlas-v2-kicker">PRIVATE OPERATING SYSTEM / TODAY</span><h1>Your day,<br/><em>in orbit.</em></h1><p>One deliberate action at a time. Your whole day, in one field of view.</p></div><button className="atlas-v2-ledger-toggle" onClick={()=>setDrawer(v=>!v)}>{drawer?'Hide':'Open'} Jarvis Ledger <ChevronRight size={15}/></button></div>
  <div className="atlas-v2-orbit-system"><div className="atlas-v2-orbit orbit-a"/><div className="atlas-v2-orbit orbit-b"/><div className="atlas-v2-orbit orbit-c"/><div className="atlas-v2-core"><span>DAILY MOMENTUM</span><strong>{momentum}<small>%</small></strong><i><b style={{transform:'rotate('+momentum*3.6+'deg)'}}/></i><small>{completeCount} / {allCount} signals aligned</small></div>
   {points.map((p,i)=><button key={p.label} className={'atlas-v2-orbit-node node-'+i} onClick={()=>setDrawer(true)}><span>{p.label}</span><b>{p.value}</b></button>)}
  </div>
  <div className={'atlas-v2-ledger'+(drawer?' is-open':'')}><div className="atlas-v2-ledger-head"><div><span className="atlas-v2-kicker">JARVIS / LIVE LEDGER</span><h2>Command the day.</h2></div><button onClick={()=>setDrawer(false)} aria-label="Close ledger"><X size={16}/></button></div>
   <form className="atlas-v2-capture" onSubmit={e=>{e.preventDefault();if(capture.trim())saveTask.mutate(capture.trim())}}><Plus size={16}/><input value={capture} onChange={e=>setCapture(e.target.value)} placeholder="Capture a thought or next action…"/><button disabled={!capture.trim()}><ArrowUpRight size={16}/></button></form>
   <div className="atlas-v2-ledger-section"><div className="atlas-v2-ledger-label"><span>TOP PRIORITIES</span><small>{taskRows.length} in orbit</small></div>{taskRows.map(t=><div className="atlas-v2-task" key={t.id}><button onClick={()=>toggleTask.mutate(t)} aria-label={'Complete '+t.title}><Check size={15}/></button><span>{t.title}</span><button className="atlas-v2-focus-link" onClick={()=>navigate('/focus?task='+t.id)}><Focus size={14}/> Focus</button></div>)}{!taskRows.length&&<p className="atlas-v2-muted">Your priority field is clear.</p>}</div>
   <div className="atlas-v2-ledger-section"><div className="atlas-v2-ledger-label"><span>HABITS / BUILD & RESIST</span></div>{habitRows.map(h=><div className="atlas-v2-task" key={h.id}><button className={(h.completed||h.done)?'is-done':''} onClick={()=>toggleHabit.mutate(h)}><Check size={15}/></button><span>{h.title||h.name}</span><small>{h.kind||h.habit_type||h.type||'Habit'}</small></div>)}</div>
   {religion==='islam'&&<div className="atlas-v2-ledger-section"><div className="atlas-v2-ledger-label"><span>SALAH RHYTHM</span><small>{prayers.filter(p=>p.completed).length}/5</small></div>{prayers.map(p=><div className="atlas-v2-task" key={p.prayer}><button className={p.completed?'is-done':''} onClick={()=>togglePrayer.mutate(p)}><Check size={15}/></button><span>{p.prayer}</span></div>)}</div>}
   {religion==='christianity'&&<div className="atlas-v2-ledger-section"><div className="atlas-v2-ledger-label"><span>DEVOTIONAL / SCRIPTURE / PRAYER</span></div>{faithRows.map(p=><div className="atlas-v2-task" key={p.activity}><button className={p.completed?'is-done':''} onClick={()=>toggleFaith.mutate(p)}><Check size={15}/></button><span>{p.activity}</span></div>)}</div>}
   <div className="atlas-v2-ledger-section"><div className="atlas-v2-ledger-label"><span>{religion==='islam'?'EVENING MUHASABAH':'EVENING REFLECTION'}</span><Sunrise size={14}/></div><input className="atlas-v2-field" value={intention} onChange={e=>setIntention(e.target.value)} placeholder="Morning intention…"/><textarea className="atlas-v2-field" value={reflection} onChange={e=>setReflection(e.target.value)} placeholder="What moved forward today?"/><button className="atlas-v2-primary" onClick={()=>saveReview.mutate()}>Save reflection</button></div>
   <div className="atlas-v2-ledger-footer"><button className="atlas-v2-primary" onClick={()=>setProof(true)}><Share2 size={15}/> Share Daily Proof</button><span>{focusMinutes} focus minutes today</span></div>
  </div>
  {mode==='life-planner'&&<><HabitMasteryPanel/><ExpenseInstrument/><UnifiedWorkPanel/></>}
  {mode==='student-os'&&<><StudentWorkspace/><FlashcardStudio/><UnifiedWorkPanel/></>}
  {mode==='second-brain'&&<><div className="atlas-v2-mode-intro"><span className="atlas-v2-kicker">SECOND BRAIN / KNOWLEDGE WORKSPACE</span><h2>Capture, connect, remember.</h2><p>Your notes, daily journal and reading library live in the Knowledge Vault.</p><button className="atlas-v2-primary" onClick={()=>navigate('/learning-library')}>Open Knowledge Vault <ArrowUpRight size={14}/></button></div><FlashcardStudio/><EvolutionInstrument/></>}
  {proof&&<div className="atlas-v2-proof-overlay"><div><button className="atlas-v2-proof-close" onClick={()=>setProof(false)}><X/></button><span className="atlas-v2-kicker">YOUR PRIVATE PROGRESS</span><strong>{momentum}%</strong><h2>Daily momentum</h2><p>{focusMinutes} minutes of focus · {completeCount} meaningful actions recorded.</p><button className="atlas-v2-primary" onClick={share}><Share2 size={15}/> Copy image / Share</button></div></div>}
 </section>
}
