import { useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Clock3, Grid3X3, Waves, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, json } from '../lib/api';
import { PageHeader } from '../components/ui';
import './stream.css';

type Task = { id:number; title:string; detail?:string; done:number; focus_minutes?:number; due_date:string|null; project_id:number|null; project_title?:string|null; priority?:number };
type CalendarEvent = { id:number; title:string; description?:string; start_at:string; end_at:string|null; project_id:number|null };
type CalendarData = { month:string; days:unknown[]; events:CalendarEvent[] };
type PlanItem = { id:string; title:string; start:string; minutes:number; kind:'task'|'commitment'; taskId?:number; projectId?:number|null };
const DAY_START=8*60, DAY_END=20*60, STEP=15;
const dateInLagos=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const monthFor=(date:string)=>date.slice(0,7);
const toLocalStamp=(date:string,minute:number)=>date+'T'+String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const minutesOf=(stamp:string)=>{const d=new Date(stamp);return d.getHours()*60+d.getMinutes()};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const overlaps=(a:number,alen:number,b:number,blen:number)=>a<b+blen&&b<a+alen;

export function StreamPage(){
  const client=useQueryClient();
  const reduced=useReducedMotion();
  const [date,setDate]=useState(dateInLagos);
  const [capacity,setCapacity]=useState(360);
  const [view,setView]=useState<'stream'|'grid'>('stream');
  const [placements,setPlacements]=useState<PlanItem[]>([]);
  const [dragging,setDragging]=useState<number|null>(null);
  const [hoverMinute,setHoverMinute]=useState<number|null>(null);
  const [pendingConflict,setPendingConflict]=useState<{task:Task;start:number;minutes:number;conflicts:PlanItem[]}|null>(null);
  const [savingId,setSavingId]=useState<number|null>(null);
  const month=monthFor(date);
  const tasks=useQuery({queryKey:['tasks'],queryFn:()=>api<Task[]>('/tasks')});
  const calendar=useQuery({queryKey:['calendar',month],queryFn:()=>api<CalendarData>('/calendar?month='+month)});
  const dayEvents=(calendar.data?.events||[]).filter(event=>event.start_at.slice(0,10)===date);
  const baseItems:PlanItem[]=useMemo(()=>dayEvents.map(event=>({id:'event-'+event.id,title:event.title,start:event.start_at.slice(0,16),minutes:event.end_at?Math.max(15,minutesOf(event.end_at)-minutesOf(event.start_at)):60,kind:'commitment',projectId:event.project_id,taskId:Number(event.description?.split('[plan-task:')[1]?.split(']')[0])||undefined})),[dayEvents]);
  const placedEventIds=new Set(placements.filter(item=>item.id.startsWith('event-')).map(item=>item.id));
  const items=useMemo(()=>[...baseItems.filter(item=>!placedEventIds.has(item.id)),...placements].sort((a,b)=>a.start.localeCompare(b.start)),[baseItems,placements]);
  const scheduledTaskIds=new Set(items.map(item=>item.taskId).filter((id):id is number=>typeof id==='number'));
  const openTasks=(tasks.data||[]).filter(task=>!task.done&&!scheduledTaskIds.has(task.id));
  const totalMinutes=items.reduce((sum,item)=>sum+item.minutes,0);
  const availableMinutes=Math.max(0,capacity-dayEvents.reduce((sum,event)=>sum+(event.end_at?Math.max(15,minutesOf(event.end_at)-minutesOf(event.start_at)):60),0));
  const overCapacity=totalMinutes>capacity;
  const createEvent=useMutation({
    mutationFn:({task,start,minutes}:{task:Task;start:number;minutes:number})=>api<CalendarEvent>('/calendar/events',json('POST',{title:task.title,description:'[plan-task:'+task.id+'] Planned task · '+minutes+' min',start_at:toLocalStamp(date,start),end_at:toLocalStamp(date,start+minutes),project_id:task.project_id||null})),
    onMutate:({task,start,minutes})=>{setSavingId(task.id);setPlacements(rows=>[...rows,{id:'draft-'+task.id,title:task.title,start:toLocalStamp(date,start),minutes,kind:'task',taskId:task.id,projectId:task.project_id}]);},
    onSuccess:(event,variables)=>{setPlacements(rows=>rows.map(item=>item.id==='draft-'+variables.task.id?{...item,id:'event-'+event.id,kind:'commitment'}:item));void client.invalidateQueries({queryKey:['calendar',month]});},
    onError:(_error,variables)=>setPlacements(rows=>rows.filter(item=>item.id!=='draft-'+variables.task.id)),
    onSettled:()=>setSavingId(null)
  });
  const commitNudge=({item,start}:{item:PlanItem;start:number})=>{setPlacements(rows=>rows.some(row=>row.id===item.id)?rows.map(row=>row.id===item.id?{...row,start:toLocalStamp(date,start)}:row):[...rows,{...item,start:toLocalStamp(date,start)}]);};
  const minuteAt=(element:HTMLDivElement,clientX:number)=>{const rect=element.getBoundingClientRect();const fraction=clamp((clientX-rect.left)/rect.width,0,1);return clamp(Math.round((DAY_START+fraction*(DAY_END-DAY_START))/STEP)*STEP,DAY_START,DAY_END-STEP);};
  const proposed=(task:Task,start:number)=>{const minutes=Math.max(15,task.focus_minutes||60);const collisions=items.filter(item=>overlaps(start,minutes,minutesOf(item.start),item.minutes));return {minutes,collisions,overload:collisions.length>0||totalMinutes+minutes>capacity};};
  const onDrop=(event:React.DragEvent<HTMLDivElement>)=>{event.preventDefault();const id=Number(event.dataTransfer.getData('text/task-id'))||dragging;const task=openTasks.find(item=>item.id===id);const start=minuteAt(event.currentTarget,event.clientX);setHoverMinute(null);setDragging(null);if(!task)return;const result=proposed(task,start);if(result.overload){setPendingConflict({task,start,minutes:result.minutes,conflicts:result.collisions});return;}createEvent.mutate({task,start,minutes:result.minutes});};
  const nudge=(item:PlanItem,delta:number)=>{const start=clamp(minutesOf(item.start)+delta,DAY_START,DAY_END-item.minutes);const collisions=items.filter(other=>other.id!==item.id&&overlaps(start,item.minutes,minutesOf(other.start),other.minutes));if(collisions.length){const task=openTasks.find(t=>t.id===item.taskId)||{id:item.taskId||0,title:item.title,project_id:item.projectId,focus_minutes:item.minutes} as Task;setPendingConflict({task,start,minutes:item.minutes,conflicts:collisions});return;}if(item.taskId){commitNudge({item,start});}};
  const resolve=()=>{if(!pendingConflict)return;window.dispatchEvent(new CustomEvent('amstreem:airlock-proposal',{detail:{verb:'Resolve plan overload',scope:`${pendingConflict.task.title} · ${date} ${toLocalStamp(date,pendingConflict.start).slice(11)} · ${pendingConflict.minutes} min overlaps ${pendingConflict.conflicts.map(item=>item.title).join(', ')||'available capacity'}`}}));setPendingConflict(null);};
  const goDate=(delta:number)=>{const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+delta);setDate(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(d));setPendingConflict(null);};
  const slotLabel=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  const conflictAt=hoverMinute!==null&&dragging!==null?proposed(openTasks.find(t=>t.id===dragging)!,hoverMinute):null;
  const riverWidth=Math.max(18,Math.min(100,capacity/720*100));
  const keyNudge=(event:React.KeyboardEvent<HTMLElement>,item:PlanItem)=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();nudge(item,event.key==='ArrowLeft'?-STEP:STEP);};
  return <main className="stream-page atlas-primitives">
    <PageHeader eyebrow="PLAN / TIME" title="The Stream" description="Lay work into the day. The river narrows where your commitments already flow."/>
    <section className="stream-toolbar">
      <div className="stream-date"><button type="button" onClick={()=>goDate(-1)} aria-label="Previous day"><ArrowLeft size={16}/></button><strong>{new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</strong><button type="button" onClick={()=>goDate(1)} aria-label="Next day"><ArrowRight size={16}/></button></div>
      <div className="stream-view" role="group" aria-label="Plan view"><button type="button" aria-pressed={view==='stream'} onClick={()=>setView('stream')}><Waves size={15}/> Stream</button><button type="button" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><Grid3X3 size={15}/> Grid</button></div>
    </section>
    <section className="stream-capacity">
      <div><span className="stream-kicker">CAPACITY BRUSH</span><strong>{(capacity/60).toFixed(1)}h available</strong><small>Set how much focused time you have for this day.</small></div>
      <input aria-label="Available daily capacity in hours" type="range" min="60" max="720" step="15" value={capacity} onChange={e=>setCapacity(Number(e.target.value))}/>
      <span className="stream-capacity__value">{Math.round(capacity/15)} × 15m</span>
    </section>
    <section className="stream-summary"><div><span>AVAILABLE AFTER COMMITMENTS</span><strong>{(availableMinutes/60).toFixed(1)}h</strong></div><div><span>PLANNED WORK</span><strong>{(placements.reduce((sum,item)=>sum+item.minutes,0)/60).toFixed(1)}h</strong></div><div className={overCapacity?'is-overload':''}><span>CAPACITY STATUS</span><strong>{overCapacity?'Overloaded':'Flowing'}</strong>{overCapacity&&<span className="stream-eddy" aria-label="Overload eddy">⟲</span>}</div></section>
    {view==='stream'?<section className="stream-canvas">
      <div className="stream-ruler">{Array.from({length:13},(_,i)=>DAY_START+i*60).map(minute=><span key={minute}>{slotLabel(minute)}</span>)}</div>
      <div className="stream-river" style={{'--river-width':riverWidth+'%'} as React.CSSProperties} onDragOver={event=>{event.preventDefault();setHoverMinute(minuteAt(event.currentTarget,event.clientX));}} onDragLeave={()=>setHoverMinute(null)} onDrop={onDrop} aria-label="Drop a task onto the river to schedule it">
        <svg className="stream-water" viewBox="0 0 1200 180" preserveAspectRatio="none" aria-hidden="true"><defs><filter id="stream-turbulence"><feTurbulence type="fractalNoise" baseFrequency=".018 .05" numOctaves="2" seed="8" result="noise">{!reduced&&<animate attributeName="baseFrequency" values=".018 .05;.03 .08;.018 .05" dur="2.8s" repeatCount="indefinite"/>}</feTurbulence><feDisplacementMap in="SourceGraphic" in2="noise" scale="12"/></filter></defs><path className={'stream-water__path'+(overCapacity||conflictAt?.overload?' is-turbulent':'')} d="M0 88 C180 45 280 125 440 82 S700 48 850 90 S1040 120 1200 76"/></svg>
        <div className="stream-capacity-channel" style={{width:riverWidth+'%'}}/>
        {items.map(item=>{const start=minutesOf(item.start);const left=(start-DAY_START)/(DAY_END-DAY_START)*100;const width=item.minutes/(DAY_END-DAY_START)*100;return <button type="button" key={item.id} className={'stream-stone '+(item.kind==='commitment'?'is-fixed':'')} style={{left:left+'%',width:Math.max(4,width)+'%'}} draggable={!!item.taskId} onDragStart={event=>{if(item.taskId){event.dataTransfer.setData('text/task-id',String(item.taskId));setDragging(item.taskId);}}} onDragEnd={()=>{setDragging(null);setHoverMinute(null);}} onKeyDown={event=>keyNudge(event,item)} aria-label={item.title+', '+item.minutes+' minutes. Use left and right arrow keys to nudge by 15 minutes.'} title={item.title+' · '+item.minutes+'m'}><span>{item.title}</span><small>{slotLabel(start)} · {item.minutes}m</small></button>})}
        {hoverMinute!==null&&<div className={'stream-drop-preview'+(conflictAt?.overload?' is-overload':'')} style={{left:((hoverMinute-DAY_START)/(DAY_END-DAY_START)*100)+'%'}}><span>{slotLabel(hoverMinute)}</span>{conflictAt?.overload&&<b>⟲ Overload</b>}</div>}
      </div>
      <p className="stream-hint">Drag a task stone from the queue into the river. Focus a placed stone and use ← / → to nudge it by 15 minutes.</p>
    </section>:<section className="stream-grid" aria-label="Grid plan view"><div className="stream-grid__head"><span>TIME</span><span>PLAN / COMMITMENTS</span></div>{Array.from({length:12},(_,i)=>DAY_START+i*60).map(minute=>{const slot=items.filter(item=>minutesOf(item.start)>=minute&&minutesOf(item.start)<minute+60);return <div className="stream-grid__row" key={minute}><time>{slotLabel(minute)}</time><div>{slot.length?slot.map(item=><article key={item.id} className={item.kind==='commitment'?'is-fixed':''}><strong>{item.title}</strong><small>{slotLabel(minutesOf(item.start))} · {item.minutes}m</small></article>):<span className="stream-grid__empty">Open water</span>}</div></div>})}</section>}
    {pendingConflict&&<section className="stream-conflict" role="alert"><span className="stream-eddy">⟲</span><div><strong>There's an eddy here.</strong><p>{pendingConflict.task.title} would overlap {pendingConflict.conflicts.map(item=>item.title).join(', ')||'the available channel'} at {slotLabel(pendingConflict.start)}. Resolve creates a proposal for review; nothing changes yet.</p></div><button type="button" onClick={resolve}>Resolve <Sparkles size={14}/></button><button type="button" className="stream-dismiss" onClick={()=>setPendingConflict(null)}>Dismiss</button></section>}
    <section className="stream-queue"><div className="stream-queue__heading"><div><span className="stream-kicker">UNPLACED STONES</span><h2>Work waiting for a place</h2></div><span>{openTasks.length} open</span></div>{openTasks.length?openTasks.map(task=><div className="stream-queue__stone" key={task.id} draggable onDragStart={event=>{event.dataTransfer.setData('text/task-id',String(task.id));setDragging(task.id);}} onDragEnd={()=>{setDragging(null);setHoverMinute(null);}}><span className="stream-queue__grip">⠿</span><div><strong>{task.title}</strong><small>{task.project_title||'Independent task'} · {task.focus_minutes||60}m</small></div><span className="stream-queue__effort">{task.focus_minutes||60}m</span></div>):<p className="stream-empty">No open tasks to place.</p>}</section>
    <p className="stream-footnote"><Clock3 size={13}/> {reduced?'Reduced motion is active — the water remains still.':'Water turbulence signals overload before you commit.'} Stream and Grid are two views of the same plan items.</p>
  </main>;
}
