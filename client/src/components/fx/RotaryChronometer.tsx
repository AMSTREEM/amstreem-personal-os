import { useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';

type Props={minutes:number;remaining:number;running:boolean;kind:'focus'|'break';sessionKey?:string|null;onChange:(minutes:number)=>void};
const polar=(angle:number,radius:number)=>({x:140+Math.sin(angle)*radius,y:140-Math.cos(angle)*radius});
export function RotaryChronometer({minutes,remaining,running,kind,sessionKey,onChange}:Props){
 const reduce=useReducedMotion(),svg=useRef<SVGSVGElement>(null);
 const value=Math.max(5,Math.min(120,minutes)),angle=(value-5)/115*Math.PI*2;
 const knob=polar(angle,108);
 const dial=(event:React.PointerEvent<SVGSVGElement>)=>{
  if(running)return;
  const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width*280-140,y=(event.clientY-rect.top)/rect.height*280-140;
  let a=Math.atan2(x,-y);if(a<0)a+=Math.PI*2;
  onChange(Math.max(5,Math.min(120,Math.round((5+a/(Math.PI*2)*115)/5)*5)));
 };
 const time=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
 return <section className={'atlas-rotary-chronometer '+(running?'is-running':'')} aria-label="Focus session duration dial">
  <div className="atlas-rotary-chronometer__instrument">
   <svg ref={svg} viewBox="0 0 280 280" role="slider" aria-label="Session length in minutes" aria-valuemin={5} aria-valuemax={120} aria-valuenow={value} tabIndex={running?-1:0} onPointerDown={event=>{if(!running){event.currentTarget.setPointerCapture(event.pointerId);dial(event);}}} onPointerMove={event=>{if(event.buttons>0)dial(event);}} onKeyDown={event=>{if(event.key==='ArrowRight'||event.key==='ArrowUp'){event.preventDefault();onChange(Math.min(120,value+5));}if(event.key==='ArrowLeft'||event.key==='ArrowDown'){event.preventDefault();onChange(Math.max(5,value-5));}}}>
    <circle cx="140" cy="140" r="124" fill="none" stroke="var(--line-soft)" strokeWidth="1"/>
    {Array.from({length:60},(_,i)=>{const a=i/60*Math.PI*2,p1=polar(a,113),p2=polar(a,i%5===0?126:119);return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--text)" strokeOpacity={i%5===0?.62:.22} strokeWidth={i%5===0?1.5:1}/>;})}
    <circle cx="140" cy="140" r="103" fill="var(--surface)" stroke="var(--line-soft)"/>
    <circle cx="140" cy="140" r="91" fill="none" stroke="var(--accent)" strokeOpacity=".28" strokeWidth="1" strokeDasharray="2 5"/>
    <path d={Array.from({length:40},(_,i)=>{const p=polar(i/39*Math.PI*2,96);return (i?'L':'M')+p.x+' '+p.y;}).join(' ')} fill="none" stroke="var(--accent)" strokeOpacity=".18" strokeWidth="1"/>
    <path d={Array.from({length:Math.max(2,Math.round(value/120*48))},(_,i)=>{const p=polar(i/48*Math.PI*2,103);return (i?'L':'M')+p.x+' '+p.y;}).join(' ')} fill="none" stroke="var(--accent-strong)" strokeWidth="2.5" strokeLinecap="round"/>
    <motion.circle cx={knob.x} cy={knob.y} r="9" fill="var(--accent-strong)" stroke="var(--surface)" strokeWidth="3" animate={{cx:knob.x,cy:knob.y}} transition={reduce?{duration:0}:{type:'spring',stiffness:260,damping:24}}/>
    <circle cx="140" cy="140" r="76" fill="var(--surface-raised)" stroke="var(--line-soft)"/>
    {running&&kind==='focus'&&[0,1,2].map(index=><motion.circle key={(sessionKey||'focus')+'-'+index} className="atlas-rotary-sonar-ring" cx="140" cy="140" r="76" fill="none" stroke="var(--accent-strong)" strokeWidth="1" initial={{r:76,opacity:.42}} animate={{r:110,opacity:0}} transition={{duration:2.4,delay:index*.8,repeat:Infinity,ease:'easeOut'}}/>)}
    <text x="140" y="111" textAnchor="middle" className="atlas-rotary-chronometer__kicker">{running?'SESSION RUNNING':kind==='break'?'RECOVERY':'SET DURATION'}</text>
    <text x="140" y="157" textAnchor="middle" className="atlas-rotary-chronometer__time">{running?time:value+'m'}</text>
    <text x="140" y="180" textAnchor="middle" className="atlas-rotary-chronometer__hint">{running?'PROTECT YOUR ATTENTION':'DRAG TO ADJUST'}</text>
   </svg>
  </div>
  <div className="atlas-rotary-chronometer__presets">{[25,45,60].map(item=><button key={item} type="button" disabled={running} aria-pressed={value===item} className={value===item?'is-active':''} onClick={()=>onChange(item)}>{item}<small>MIN</small></button>)}</div>
 </section>;
}
