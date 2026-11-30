import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Check, Circle, Orbit, Sun } from 'lucide-react';
import { OdometerNumber } from './OdometerNumber';

type Task = { id:number; title:string; done:number };
type Habit = { id:number; title:string; emoji:string; done:number };
type Prayer = { prayer:string; completed:number };
type Props = { tasks:Task[]; habits:Habit[]; prayers:Prayer[]; activePrayer:string; completed:number; onCompleteTask:(task:Task)=>void; onFocusTask:(task:Task)=>void; onCompleteHabit:(habit:Habit)=>void; onPrayer:(prayer:Prayer)=>void };

const prayerAngles = [{name:'Fajr',angle:-90},{name:'Dhuhr',angle:-18},{name:'Asr',angle:54},{name:'Maghrib',angle:126},{name:'Isha',angle:198}];
const polar=(angle:number,radius:number)=>({x:180+Math.cos(angle*Math.PI/180)*radius,y:180+Math.sin(angle*Math.PI/180)*radius});

export function CelestialOrrery({tasks,habits,prayers,activePrayer,completed,onCompleteTask,onFocusTask,onCompleteHabit,onPrayer}:Props){
 const reduce=useReducedMotion();
 const [ripple,setRipple]=useState(0);
 const nodes=useMemo(()=>[
  ...tasks.slice(0,3).map((item,index)=>({id:'task-'+item.id,label:item.title,kind:'task' as const,item,angle:-90+index*120,radius:105})),
  ...habits.slice(0,3).map((item,index)=>({id:'habit-'+item.id,label:item.title,kind:'habit' as const,item,angle:-30+index*120,radius:139}))
 ],[tasks,habits]);
 const active=prayers.find(item=>item.prayer.toLowerCase()===activePrayer.toLowerCase());
 const activate=(node:typeof nodes[number])=>{
  setRipple(value=>value+1);
  if(node.kind==='task')onCompleteTask(node.item as Task); else onCompleteHabit(node.item as Habit);
 };
 const dragEnd=(event:React.PointerEvent<SVGGElement>)=>{
  const rect=event.currentTarget.ownerSVGElement?.getBoundingClientRect();
  if(!rect)return;
  const x=(event.clientX-rect.left)/rect.width*360,y=(event.clientY-rect.top)/rect.height*360;
  if(Math.hypot(x-180,y-180)<62){
   const id=event.currentTarget.dataset.nodeId||'';
   const node=nodes.find(item=>item.id===id);
   if(node?.kind==='task')onFocusTask(node.item as Task);
  }
 };
 return <section className="atlas-orrery" aria-label="Interactive celestial day orrery">
  <header className="atlas-orrery__head"><div><span className="atlas-instrument-kicker">DAILY INSTRUMENT / 01</span><h2>The shape of today</h2><p>Complete a node to mark progress. Drag a priority into the centre to focus it.</p></div><div className="atlas-orrery__score"><span>RHYTHM MARKS</span><b><OdometerNumber value={completed}/><small> completed</small></b></div></header>
  <div className="atlas-orrery__stage">
   <svg viewBox="0 0 360 360" role="group" aria-label="Prayer horizons and orbiting priorities">
    <defs><radialGradient id="atlas-orbit-core"><stop offset="0" stopColor="var(--accent-wash)"/><stop offset="1" stopColor="var(--surface)" stopOpacity=".1"/></radialGradient></defs>
    {[62,105,139,164].map((r,index)=><circle key={r} cx="180" cy="180" r={r} fill="none" stroke="var(--line-soft)" strokeWidth={index===0?1.2:1} strokeDasharray={index===3?'1 5':'none'} />)}
    {prayerAngles.map((prayer,index)=>{
      const a=prayer.angle*Math.PI/180, p=polar(prayer.angle,164), done=!!prayers.find(item=>item.prayer===prayer.name)?.completed,isActive=activePrayer===prayer.name;
      const start=polar(prayer.angle-20,164),end=polar(prayer.angle+20,164);
      return <g key={prayer.name} className={isActive?'is-current':''} onClick={()=>{const row=prayers.find(item=>item.prayer===prayer.name);if(row)onPrayer(row);}} role="button" tabIndex={0} aria-label={prayer.name+(done?', recorded':', not recorded')} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();const row=prayers.find(item=>item.prayer===prayer.name);if(row)onPrayer(row);}}}>
       <path d={`M ${start.x} ${start.y} A 164 164 0 0 1 ${end.x} ${end.y}`} fill="none" stroke={isActive?'var(--accent-strong)':done?'var(--accent)':'var(--line-soft)'} strokeWidth={isActive?4:2} strokeLinecap="round"/>
       <circle cx={p.x} cy={p.y} r={isActive?5:3.5} fill={done||isActive?'var(--accent-strong)':'var(--surface-raised)'} stroke="var(--accent-strong)" strokeWidth="1"/>
       <text x={p.x} y={p.y+(p.y<180?-12:18)} textAnchor="middle" className="atlas-orrery__prayer-label">{prayer.name.toUpperCase()}</text>
      </g>;
    })}
    <circle cx="180" cy="180" r="56" fill="url(#atlas-orbit-core)" stroke="var(--line-soft)"/>
    <circle cx="180" cy="180" r="43" fill="none" stroke="var(--accent)" strokeOpacity=".45" strokeDasharray="2 4"/>
    <text x="180" y="173" textAnchor="middle" className="atlas-orrery__core-label">TODAY</text>
    <text x="180" y="195" textAnchor="middle" className="atlas-orrery__core-score">{completed.toString().padStart(2,'0')}</text>
    <text x="180" y="211" textAnchor="middle" className="atlas-orrery__core-sub">MARKS</text>
    {ripple>0&&<motion.circle key={ripple} cx="180" cy="180" r="52" fill="none" stroke="var(--accent-strong)" strokeWidth="1.5" initial={{r:52,opacity:.8}} animate={{r:172,opacity:0}} transition={{duration:reduce?.1:.8,ease:'easeOut'}}/>}
    {nodes.map((node,index)=>{
      const p=polar(node.angle,node.radius),done=!!node.item.done;
      return <motion.g key={node.id} data-node-id={node.id} className={'atlas-orrery__node '+(done?'is-done':'')} initial={false} animate={{x:0,y:0}} transition={{type:'spring',stiffness:180,damping:18}} onPointerDown={event=>event.currentTarget.setPointerCapture(event.pointerId)} onPointerUp={dragEnd}>
       <circle cx={p.x} cy={p.y} r="23" fill="var(--surface-raised)" stroke={done?'var(--accent-strong)':'var(--line-soft)'} strokeWidth="1"/>
       <circle cx={p.x} cy={p.y} r="19" fill="none" stroke="var(--accent)" strokeOpacity=".28" strokeDasharray="2 4"/>
       <foreignObject x={p.x-15} y={p.y-15} width="30" height="30"><button xmlns="http://www.w3.org/1999/xhtml" type="button" className="atlas-orrery__node-button" aria-label={(done?'Reopen ':'Complete ')+node.label} onClick={()=>activate(node)}>{done?<Check size={13}/>:node.kind==='task'?<Circle size={13}/>:<span>{(node.item as Habit).emoji||'•'}</span>}</button></foreignObject>
       <text x={p.x} y={p.y+34} textAnchor="middle" className="atlas-orrery__node-label">{node.label.length>15?node.label.slice(0,13)+'…':node.label}</text>
      </motion.g>;
    })}
   </svg>
   <div className="atlas-orrery__centre-hint"><Orbit size={13}/> Drag a task to the centre to focus</div>
  </div>
  <div className="atlas-orrery__legend"><span><i className="is-priority"/> PRIORITIES</span><span><i className="is-habit"/> HABITS</span><span><i className="is-prayer"/> SALAH HORIZONS</span></div>
  <div className="atlas-orrery__active"><Sun size={15}/><span>ACTIVE WINDOW</span><b>{activePrayer}</b>{active&&<small>{active.completed?'Recorded':'Tap the arc to record this prayer'}</small>}</div>
 </section>;
}
