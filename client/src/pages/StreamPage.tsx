import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Clock3, Grid3X3, Waves, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, json } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PageHeader } from '../components/ui';
import { buildCapacityProfile, DAY_END, DAY_START, findPlanConflicts, isOverCapacity, minuteOf, SLOT_MINUTES, slotForCoordinate, toLocalStamp } from '../modules/stream/stream-model.mjs';
import './stream.css';

type Task = { id:number; title:string; detail?:string; done:number; focus_minutes?:number; due_date:string|null; project_id:number|null; project_title?:string|null; priority?:number };
type CalendarEvent = { id:number; title:string; description?:string; start_at:string; end_at:string|null; project_id:number|null };
type CalendarData = { month:string; days:unknown[]; events:CalendarEvent[] };
type PlanItem = { id:string; title:string; start:string; minutes:number; kind:'task'|'commitment'; taskId?:number; projectId?:number|null; description?:string };
type DragPayload = { kind:'task'; id:number } | { kind:'item'; id:string };
type Conflict = { title:string; start:number; minutes:number; conflicts:PlanItem[]; itemId?:string; taskId?:number };
const CAPACITY_KEY='amstreem-stream-capacity-v1';
const dateInLagos=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const monthFor=(date:string)=>date.slice(0,7);
const minutesOf=minuteOf;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const slotLabel=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const eventId=(id:string)=>Number(id.replace('event-',''));

function readCapacity(date:string) {
  try {
    const values=JSON.parse(localStorage.getItem(CAPACITY_KEY)||'{}') as Record<string,number>;
    const value=values[date];
    return Number.isFinite(value)?clamp(Math.round(value/SLOT_MINUTES)*SLOT_MINUTES,60,720):360;
  } catch { return 360; }
}

export function StreamPage(){
  const client=useQueryClient();
  const reduced=useReducedMotion();
  const [date,setDate]=useState(dateInLagos);
  const [capacity,setCapacity]=useState(()=>readCapacity(dateInLagos()));
  const [view,setView]=useState<'stream'|'grid'>('stream');
  const [placements,setPlacements]=useState<PlanItem[]>([]);
  const [dragging,setDragging]=useState<DragPayload|null>(null);
  const [hoverMinute,setHoverMinute]=useState<number|null>(null);
  const [pendingConflict,setPendingConflict]=useState<Conflict|null>(null);
  const [proposalError,setProposalError]=useState('');
  const [resolving,setResolving]=useState(false);
  const month=monthFor(date);
  const tasks=useQuery({queryKey:['tasks'],queryFn:()=>api<Task[]>('/tasks')});
  const calendar=useQuery({queryKey:['calendar',month],queryFn:()=>api<CalendarData>('/calendar?month='+month)});

  useEffect(()=>{setCapacity(readCapacity(date));setPlacements([]);setPendingConflict(null);},[date]);
  useEffect(()=>{
    try {
      const values=JSON.parse(localStorage.getItem(CAPACITY_KEY)||'{}') as Record<string,number>;
      values[date]=capacity;
      localStorage.setItem(CAPACITY_KEY,JSON.stringify(values));
    } catch { /* Capacity remains available for this session if storage is blocked. */ }
  },[capacity,date]);

  const dayEvents=(calendar.data?.events||[]).filter(event=>event.start_at.slice(0,10)===date);
  const baseItems:PlanItem[]=useMemo(()=>dayEvents.map(event=>({
    id:'event-'+event.id,title:event.title,start:event.start_at.slice(0,16),
    minutes:event.end_at?Math.max(SLOT_MINUTES,minutesOf(event.end_at)-minutesOf(event.start_at)):60,
    kind:'commitment',projectId:event.project_id,description:event.description,
    taskId:Number(event.description?.split('[plan-task:')[1]?.split(']')[0])||undefined
  })),[dayEvents]);
  const placedEventIds=new Set(placements.filter(item=>item.id.startsWith('event-')).map(item=>item.id));
  const items=useMemo(()=>[...baseItems.filter(item=>!placedEventIds.has(item.id)),...placements].sort((a,b)=>a.start.localeCompare(b.start)),[baseItems,placements]);
  const scheduledTaskIds=new Set(items.map(item=>item.taskId).filter((id):id is number=>typeof id==='number'));
  const openTasks=(tasks.data||[]).filter(task=>!task.done&&!scheduledTaskIds.has(task.id));
  const totalMinutes=items.reduce((sum,item)=>sum+item.minutes,0);
  const fixedItems=items.filter(item=>item.kind==='commitment'&&!item.taskId);
  const availableMinutes=Math.max(0,capacity-fixedItems.reduce((sum,item)=>sum+item.minutes,0));
  const overCapacity=totalMinutes>capacity;
  const profile=useMemo(()=>buildCapacityProfile({capacityMinutes:capacity,commitments:fixedItems}),[capacity,fixedItems]);
  const createEvent=useMutation({
    mutationFn:({task,start,minutes}:{task:Task;start:number;minutes:number})=>api<CalendarEvent>('/calendar/events',json('POST',{
      title:task.title,description:'[plan-task:'+task.id+'] Planned task · '+minutes+' min',
      start_at:toLocalStamp(date,start),end_at:toLocalStamp(date,start+minutes),project_id:task.project_id||null
    })),
    onMutate:({task,start,minutes})=>{
      setPlacements(rows=>[...rows,{id:'draft-'+task.id,title:task.title,start:toLocalStamp(date,start),minutes,kind:'task',taskId:task.id,projectId:task.project_id}]);
    },
    onSuccess:(event,variables)=>{
      setPlacements(rows=>rows.map(item=>item.id==='draft-'+variables.task.id?{...item,id:'event-'+event.id,kind:'commitment'}:item));
      void client.invalidateQueries({queryKey:['calendar',month]});
      void client.invalidateQueries({queryKey:['tasks']});
    },
    onError:(_error,variables)=>setPlacements(rows=>rows.filter(item=>item.id!=='draft-'+variables.task.id)),
  });

  const moveEvent=useMutation({
    mutationFn:async({item,start}:{item:PlanItem;start:number})=>{
      const id=eventId(item.id);
      const created=await api<CalendarEvent>('/calendar/events',json('POST',{
        title:item.title,description:item.description||(item.taskId?'[plan-task:'+item.taskId+'] Planned task · '+item.minutes+' min':'Rescheduled from Stream'),
        start_at:toLocalStamp(date,start),end_at:toLocalStamp(date,start+item.minutes),project_id:item.projectId||null
      }));
      try { await api('/calendar/events/'+id,{method:'DELETE'}); }
      catch(error) { await api('/calendar/events/'+created.id,{method:'DELETE'}); throw error; }
      return created;
    },
    onSuccess:(created,variables)=>{
      setPlacements(rows=>rows.map(row=>row.id===variables.item.id?{...row,id:'event-'+created.id,start:created.start_at.slice(0,16),description:created.description}:row));
      void client.invalidateQueries({queryKey:['calendar',month]});void client.invalidateQueries({queryKey:['tasks']});
    }
  });

  const minuteAt=(element:HTMLDivElement,clientX:number)=>slotForCoordinate(clientX,element.getBoundingClientRect());
  const assess=(title:string,start:number,minutes:number,excludeId?:string,taskId?:number)=>{
    const conflicts=findPlanConflicts(items,start,minutes,excludeId);
    const capacityConflict=isOverCapacity(items,capacity,minutes,excludeId);
    return {title,start,minutes,conflicts,itemId:excludeId,taskId,overload:conflicts.length>0||capacityConflict};
  };
  const dragAssessment=()=>{
    if(!dragging||hoverMinute===null)return null;
    if(dragging.kind==='task'){
      const task=openTasks.find(item=>item.id===dragging.id);
      return task?assess(task.title,hoverMinute,Math.max(SLOT_MINUTES,task.focus_minutes||60),undefined,task.id):null;
    }
    const item=items.find(row=>row.id===dragging.id);
    return item?assess(item.title,hoverMinute,item.minutes,item.id,item.taskId):null;
  };
  const conflictAt=dragAssessment();

  const onDrop=(event:React.DragEvent<HTMLDivElement>)=>{
    event.preventDefault();
    const raw=event.dataTransfer.getData('application/x-amstreem-plan-item');
    let payload:DragPayload|null=null;
    try { payload=raw?JSON.parse(raw) as DragPayload:null; } catch { payload=null; }
    payload=payload||dragging;
    const start=minuteAt(event.currentTarget,event.clientX);
    setHoverMinute(null);setDragging(null);
    if(!payload)return;
    if(payload.kind==='task'){
      const task=openTasks.find(item=>item.id===payload!.id);
      if(!task)return;
      const result=assess(task.title,start,Math.max(SLOT_MINUTES,task.focus_minutes||60),undefined,task.id);
      if(result.overload){setPendingConflict(result);return;}
      createEvent.mutate({task,start,minutes:result.minutes});
      return;
    }
    const item=items.find(row=>row.id===payload!.id);
    if(!item)return;
    const result=assess(item.title,start,item.minutes,item.id,item.taskId);
    if(result.overload){setPendingConflict(result);return;}
    moveEvent.mutate({item,start});
  };

  const nudge=(item:PlanItem,delta:number)=>{
    const start=clamp(Math.round((minutesOf(item.start)+delta)/SLOT_MINUTES)*SLOT_MINUTES,DAY_START,DAY_END-item.minutes);
    if(start===minutesOf(item.start))return;
    const result=assess(item.title,start,item.minutes,item.id,item.taskId);
    if(result.overload){setPendingConflict(result);return;}
    moveEvent.mutate({item,start});
  };

  const resolve=async()=>{
    if(!pendingConflict)return;
    setProposalError('');
    setResolving(true);
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user)throw new Error('Sign in again before creating an Airlock proposal.');
      const payload={
        date,task_title:pendingConflict.title,proposed_start:toLocalStamp(date,pendingConflict.start),
        effort_minutes:pendingConflict.minutes,conflicts:pendingConflict.conflicts.map(item=>({id:item.id,title:item.title,start:item.start,minutes:item.minutes})),
        reason:'The proposed placement overlaps a fixed commitment or exceeds the stated daily capacity.'
      };
      const graphClient=supabase as unknown as SupabaseClient<any>;
      const {data,error}=await graphClient.from('proposals').insert({
        user_id:user.id,kind:'plan.overload_resolution',payload,
        diff:{operation:'reschedule',date,proposed_start:payload.proposed_start,effort_minutes:payload.effort_minutes},
        risk:'medium'
      }).select('id').single();
      if(error)throw error;
      window.dispatchEvent(new CustomEvent('amstreem:airlock-proposal',{detail:{
        verb:'Resolve plan overload',scope:pendingConflict.title+' · '+payload.proposed_start.slice(11)+' · '+pendingConflict.minutes+' min',
        proposalId:data.id
      }}));
      setPendingConflict(null);
    }catch(error){setProposalError(error instanceof Error?error.message:'Could not create the Airlock proposal.');}
    finally{setResolving(false);}
  };

  const goDate=(delta:number)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+delta);setDate(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(d));};
  const keyNudge=(event:React.KeyboardEvent<HTMLElement>,item:PlanItem)=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();nudge(item,event.key==='ArrowLeft'?-SLOT_MINUTES:SLOT_MINUTES);
  };
  const startDrag=(event:React.DragEvent, payload:DragPayload)=>{
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('application/x-amstreem-plan-item',JSON.stringify(payload));
    setDragging(payload);
  };

  return <main className="stream-page atlas-primitives">
    <PageHeader eyebrow="PLAN / TIME" title="The Stream" description="Lay work into the day. The river narrows where your commitments already flow."/>
    <section className="stream-toolbar">
      <div className="stream-date"><button type="button" onClick={()=>goDate(-1)} aria-label="Previous day"><ArrowLeft size={16}/></button><strong>{new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</strong><button type="button" onClick={()=>goDate(1)} aria-label="Next day"><ArrowRight size={16}/></button></div>
      <div className="stream-view" role="group" aria-label="Plan view"><button type="button" aria-pressed={view==='stream'} onClick={()=>setView('stream')}><Waves size={15}/> Stream</button><button type="button" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><Grid3X3 size={15}/> Grid</button></div>
    </section>
    <section className="stream-capacity">
      <div><span className="stream-kicker">CAPACITY BRUSH</span><strong>{(capacity/60).toFixed(1)}h available</strong><small>Set the focused time you can actually give today.</small></div>
      <input aria-label="Available daily capacity in hours" type="range" min="60" max="720" step="15" value={capacity} onChange={event=>setCapacity(Number(event.target.value))}/>
      <span className="stream-capacity__value">{Math.round(capacity/15)} × 15m</span>
    </section>
    <section className="stream-summary"><div><span>AVAILABLE AFTER FIXED COMMITMENTS</span><strong>{(availableMinutes/60).toFixed(1)}h</strong></div><div><span>PLANNED TIME</span><strong>{(totalMinutes/60).toFixed(1)}h</strong></div><div className={overCapacity?'is-overload':''}><span>CAPACITY STATUS</span><strong>{overCapacity?'Overloaded':'Flowing'}</strong>{overCapacity&&<span className="stream-eddy" aria-label="Overload eddy">⟲</span>}</div></section>
    {tasks.isError||calendar.isError?<section className="stream-state" role="alert"><strong>Plan data could not be loaded.</strong><p>{tasks.error?.message||calendar.error?.message}</p><button type="button" onClick={()=>{void tasks.refetch();void calendar.refetch();}}>Retry</button></section>:null}
    {view==='stream'?<section className="stream-canvas">
      <div className="stream-ruler">{Array.from({length:13},(_,index)=>DAY_START+index*60).map(minute=><span key={minute}>{slotLabel(minute)}</span>)}</div>
      <div className={'stream-river'+(conflictAt?.overload?' is-overload':'')} onDragOver={event=>{event.preventDefault();setHoverMinute(minuteAt(event.currentTarget,event.clientX));}} onDragLeave={()=>setHoverMinute(null)} onDrop={onDrop} aria-label="Drop a task or move a stone on the river to schedule it">
        <svg className="stream-water" viewBox="0 0 1200 180" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="stream-turbulence"><feTurbulence type="fractalNoise" baseFrequency=".018 .05" numOctaves="2" seed="8" result="noise">{!reduced&&<animate attributeName="baseFrequency" values=".018 .05;.03 .08;.018 .05" dur="2.8s" repeatCount="indefinite"/>}</feTurbulence><feDisplacementMap in="SourceGraphic" in2="noise" scale="12"/></filter></defs><path className={'stream-water__path'+(overCapacity||conflictAt?.overload?' is-turbulent':'')} d="M0 88 C180 45 280 125 440 82 S700 48 850 90 S1040 120 1200 76" style={reduced?{filter:'none'}:undefined}/></svg>
        <div className="stream-capacity-profile" aria-hidden="true">{profile.map(slot=><span key={slot.minute} className={slot.blocked?'is-blocked':''} style={{left:((slot.minute-DAY_START)/(DAY_END-DAY_START)*100)+'%',width:(SLOT_MINUTES/(DAY_END-DAY_START)*100)+'%',height:slot.width+'%'}}/>)}</div>
        {items.map(item=>{
          const start=minutesOf(item.start),left=(start-DAY_START)/(DAY_END-DAY_START)*100,width=item.minutes/(DAY_END-DAY_START)*100;
          return <button type="button" key={item.id} className={'stream-stone '+(item.taskId?'is-task':'is-fixed')} style={{left:left+'%',width:Math.max(4,width)+'%'}} draggable onDragStart={event=>startDrag(event,{kind:'item',id:item.id})} onDragEnd={()=>{setDragging(null);setHoverMinute(null);}} onKeyDown={event=>keyNudge(event,item)} aria-label={item.title+', '+item.minutes+' minutes. Drag to move or use left and right arrow keys to nudge by 15 minutes.'} title={item.title+' · '+item.minutes+'m'}><span>{item.title}</span><small>{slotLabel(start)} · {item.minutes}m</small></button>;
        })}
        {hoverMinute!==null&&<div className={'stream-drop-preview'+(conflictAt?.overload?' is-overload':'')} style={{left:((hoverMinute-DAY_START)/(DAY_END-DAY_START)*100)+'%'}}><span>{slotLabel(hoverMinute)}</span>{conflictAt?.overload&&<b>⟲ Overload before drop</b>}</div>}
      </div>
      <p className="stream-hint">Drag an unplaced task or a scheduled stone. Focus a stone and use ← / → to nudge it by 15 minutes.</p>
    </section>:<section className="stream-grid" aria-label="Grid plan view"><div className="stream-grid__head"><span>TIME</span><span>PLAN / COMMITMENTS</span></div>{Array.from({length:12},(_,index)=>DAY_START+index*60).map(minute=>{const slot=items.filter(item=>minutesOf(item.start)>=minute&&minutesOf(item.start)<minute+60);return <div className="stream-grid__row" key={minute}><time>{slotLabel(minute)}</time><div>{slot.length?slot.map(item=><article key={item.id} className={item.taskId?'is-task':''}><strong>{item.title}</strong><small>{slotLabel(minutesOf(item.start))} · {item.minutes}m</small><button type="button" onClick={()=>nudge(item,-SLOT_MINUTES)} aria-label={'Move '+item.title+' 15 minutes earlier'}>−15m</button><button type="button" onClick={()=>nudge(item,SLOT_MINUTES)} aria-label={'Move '+item.title+' 15 minutes later'}>+15m</button></article>):<span className="stream-grid__empty">Open water</span>}</div></div>})}</section>}
    {pendingConflict&&<section className="stream-conflict" role="alert"><span className="stream-eddy">⟲</span><div><strong>There's an eddy here.</strong><p>{pendingConflict.title} at {slotLabel(pendingConflict.start)} needs {pendingConflict.minutes} minutes and would overlap {pendingConflict.conflicts.map(item=>item.title).join(', ')||'the available daily capacity'}. Resolve creates a reviewable Airlock proposal; nothing moves yet.</p>{proposalError&&<small className="stream-error">{proposalError}</small>}</div><button type="button" onClick={()=>void resolve()} disabled={resolving}><Sparkles size={14}/>{resolving?'Creating…':'Resolve'}</button><button type="button" className="stream-dismiss" onClick={()=>{setPendingConflict(null);setProposalError('');}}>Dismiss</button></section>}
    <section className="stream-queue"><div className="stream-queue__heading"><div><span className="stream-kicker">UNPLACED STONES</span><h2>Work waiting for a place</h2></div><span>{openTasks.length} open</span></div>{openTasks.length?openTasks.map(task=><div className="stream-queue__stone" key={task.id} draggable onDragStart={event=>startDrag(event,{kind:'task',id:task.id})} onDragEnd={()=>{setDragging(null);setHoverMinute(null);}}><span className="stream-queue__grip">⠿</span><div><strong>{task.title}</strong><small>{task.project_title||'Independent task'} · {task.focus_minutes||60}m</small></div><span className="stream-queue__effort">{task.focus_minutes||60}m</span></div>):<p className="stream-empty">No open tasks to place.</p>}</section>
    <p className="stream-footnote"><Clock3 size={13}/> {reduced?'Reduced motion is active — turbulence and displacement are disabled.':'Water turbulence signals overload before you commit.'} Stream and Grid read the same calendar events and task queue.</p>
  </main>;
}
