import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, BookOpen, CalendarClock, FileText, Focus, Goal, Network, NotebookPen, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAtlasGoals, useAtlasTasks, type AtlasTask } from '../v2/atlasData';
import { StudentWorkspace } from '../v2/StudentWorkspace';
import { FlashcardStudio } from '../v2/FlashcardStudio';
import { SecondBrainVault } from '../v2/SecondBrainVault';
import { FocusCockpit } from '../v2/FocusCockpit';
import { EvolutionInstrument } from '../v2/EvolutionInstrument';

type Course = { id:number; title:string; subject:string; target_date?:string; lessons:{id:number;title:string;status:string}[] };
type Note = { id:number; title:string; body:string };
type Reading = { id:number; title:string; author?:string; status:string; item_type:string };
type Node = { id:string; title:string; kind:'note'|'book'|'goal'; x:number; y:number; detail:string };

export function StudentCommandWorkspace() {
  const navigate = useNavigate();
  const courses = useQuery({ queryKey:['learning-paths'], queryFn:()=>api<Course[]>('/learning/paths') });
  const tasks = useAtlasTasks();
  const today = new Date();
  const deadlines = useMemo(() => [
    ...(courses.data||[]).filter(c=>c.target_date).map(c=>({id:'course-'+c.id,title:c.title,kind:'Exam / course target',date:c.target_date!,tag:c.subject||'COURSE'})),
    ...((tasks.data||[]) as (AtlasTask & {category?:string})[]).filter(t=>!t.done&&t.due_date&&(t.category==='Learning'||t.project_title)).map(t=>({id:'task-'+t.id,title:t.title,kind:'Assignment',date:t.due_date!,tag:t.project_title||'LEARNING'}))
  ].map(x=>({...x,days:Math.ceil((new Date(x.date+'T12:00:00').getTime()-today.getTime())/86400000)})).sort((a,b)=>a.days-b.days).slice(0,6),[courses.data,tasks.data,today.toDateString()]);
  const learningTasks = ((tasks.data||[]) as (AtlasTask & {category?:string;status?:string})[]).filter(t=>t.category==='Learning'&&!t.parent_task_id);
  const lanes = [
    {label:'To study',rows:learningTasks.filter(t=>!t.done&&(t.focus_minutes||0)===0)},
    {label:'In progress',rows:learningTasks.filter(t=>!t.done&&(t.focus_minutes||0)>0)},
    {label:'Submitted',rows:learningTasks.filter(t=>!!t.done)}
  ];
  const hours = (tasks.data||[]).reduce((sum,t)=>sum+(t.focus_minutes||0),0)/60;
  return <div className="evo-mode-page evo-student">
    <header className="evo-mode-heading"><div><span className="evo-kicker">STUDENT OS / ACADEMIC COMMAND</span><h1>Make learning <em>measurable.</em></h1><p>Course milestones, urgent deadlines and active recall in one academic cockpit.</p></div><button className="evo-button evo-button-primary" onClick={()=>navigate('/focus')}><Focus size={16}/> Start a study block <ArrowRight size={15}/></button></header>
    <section className="evo-student-radar evo-panel">
      <div className="evo-panel-heading"><div><span className="evo-kicker">DEADLINE RADAR</span><h2>What is approaching</h2><p>Sorted by urgency from your saved courses and learning tasks.</p></div><div className="evo-study-hours"><b>{hours.toFixed(1)}h</b><span>FOCUS HOURS LOGGED</span></div></div>
      <div className="evo-radar-layout"><svg viewBox="0 0 520 210" role="img" aria-label="Upcoming exam and assignment timeline radar"><path d="M28 180 A232 160 0 0 1 492 180" fill="none" stroke="var(--line)" strokeWidth="1.5"/><path d="M90 180 A170 116 0 0 1 430 180" fill="none" stroke="var(--line)" strokeDasharray="3 7"/><path d="M150 180 A110 74 0 0 1 370 180" fill="none" stroke="var(--line)" strokeDasharray="3 7"/><path d="M260 180 L260 16" stroke="var(--line)" strokeDasharray="3 6"/>{deadlines.map((d,i)=>{const angle=(i/(Math.max(1,deadlines.length-1)))*Math.PI;const radius=72+Math.min(90,Math.max(0,d.days)*1.1);const x=260+Math.cos(Math.PI-angle)*Math.min(220,radius*1.3);const y=180-Math.sin(angle)*Math.min(150,radius);return <g key={d.id}><line x1="260" y1="180" x2={x} y2={y} stroke="var(--accent)" opacity=".22"/><circle cx={x} cy={y} r="6" fill="var(--accent)"/><circle cx={x} cy={y} r="11" fill="none" stroke="var(--accent)" opacity=".3"/></g>})}<text x="260" y="204" textAnchor="middle">TODAY</text></svg>
        <div className="evo-deadline-list">{deadlines.map(d=><article key={d.id}><span className="evo-deadline-tag">{d.tag}</span><div><b>{d.title}</b><small>{d.kind} · {d.date}</small></div><strong className={d.days<=3?'is-urgent':''}>{d.days<0?Math.abs(d.days)+'d late':d.days===0?'Today':d.days+'d'}</strong></article>)}{!deadlines.length&&<p className="evo-empty">No upcoming deadlines yet. Add a target date to a course or learning task.</p>}</div>
      </div>
    </section>
    <section className="evo-student-board"><div className="evo-section-heading"><div><span className="evo-kicker">COURSE INTELLIGENCE</span><h2>Your academic portfolio</h2></div><span>{courses.data?.length||0} COURSES</span></div><StudentWorkspace/></section>
    <section className="evo-panel"><div className="evo-section-heading"><div><span className="evo-kicker">ASSIGNMENT PIPELINE</span><h2>Move work forward</h2></div><button className="evo-button" onClick={()=>navigate('/database')}>Open shared database <ArrowRight size={14}/></button></div><div className="evo-assignment-lanes">{lanes.map(l=><section key={l.label}><header><b>{l.label}</b><span>{l.rows.length}</span></header>{l.rows.slice(0,5).map(t=><article key={t.id}><b>{t.title}</b><small>{t.due_date||'No deadline'}</small></article>)}{!l.rows.length&&<p>No items here yet.</p>}</section>)}</div></section>
    <section className="evo-panel"><div className="evo-section-heading"><div><span className="evo-kicker">ACTIVE RECALL / SM-2</span><h2>Strengthen what you know</h2></div><span className="evo-key-hint">SPACE TO FLIP · 1–4 TO RATE</span></div><FlashcardStudio/></section>
    <section className="evo-panel"><div className="evo-section-heading"><div><span className="evo-kicker">TACTILE FOCUS CHRONOMETER</span><h2>Protect a block of attention.</h2></div></div><FocusCockpit/></section>
  </div>;
}

export function KnowledgeConstellation() {
  const navigate = useNavigate();
  const [pan,setPan] = useState({x:0,y:0});
  const [drag,setDrag] = useState<{x:number;y:number;px:number;py:number}|null>(null);
  const notes = useQuery({queryKey:['notes'],queryFn:()=>api<Note[]>('/notes')});
  const reading = useQuery({queryKey:['reading-items'],queryFn:()=>api<Reading[]>('/reading-items')});
  const goals = useAtlasGoals();
  const nodes:Node[] = [
    ...(notes.data||[]).slice(0,7).map((n,i)=>({id:'note-'+n.id,title:n.title||'Untitled note',kind:'note' as const,x:95+(i%3)*145,y:82+Math.floor(i/3)*120,detail:'NOTE'})),
    ...(reading.data||[]).slice(0,5).map((n,i)=>({id:'book-'+n.id,title:n.title,kind:'book' as const,x:165+(i%2)*180,y:340+Math.floor(i/2)*100,detail:'READING'})),
    ...(goals.data||[]).slice(0,5).map((g,i)=>({id:'goal-'+g.id,title:g.title,kind:'goal' as const,x:555+(i%2)*145,y:90+Math.floor(i/2)*125,detail:'GOAL'}))
  ];
  const activate=(node:Node)=>{if(node.kind==='note')navigate('/brain-study?tab=notes&note='+node.id.replace('note-',''));else if(node.kind==='book')navigate('/brain-study?tab=library&reading='+node.id.replace('book-',''));else navigate('/goals');};
  const pointDown=(e:React.PointerEvent<SVGSVGElement>)=>{if((e.target as Element).closest('[data-constellation-node]'))return;setDrag({x:e.clientX,y:e.clientY,px:pan.x,py:pan.y});e.currentTarget.setPointerCapture(e.pointerId)};
  const pointMove=(e:React.PointerEvent<SVGSVGElement>)=>{if(drag)setPan({x:drag.px+e.clientX-drag.x,y:drag.py+e.clientY-drag.y})};
  return <section className="evo-constellation evo-panel"><div className="evo-panel-heading"><div><span className="evo-kicker">KNOWLEDGE CONSTELLATION</span><h2>Ideas are connected.</h2><p>Drag the map. Select a star to open its source.</p></div><div className="evo-constellation-legend"><span>● Notes</span><span>● Reading</span><span>● Goals</span></div></div>
    <svg viewBox="0 0 760 490" role="img" aria-label="Pannable map of notes, reading and goals" onPointerDown={pointDown} onPointerMove={pointMove} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)}>
      <g transform={'translate('+pan.x+' '+pan.y+')'}>
        {nodes.map((n,i)=>{const anchor=nodes[(i+1)%Math.max(nodes.length,1)];return <path key={'line-'+n.id} d={'M '+n.x+' '+n.y+' Q '+((n.x+anchor.x)/2)+' '+(Math.min(n.y,anchor.y)-35)+' '+anchor.x+' '+anchor.y} className="evo-filament"/>})}
        {nodes.map(n=><g key={n.id} data-constellation-node role="button" tabIndex={0} aria-label={'Open '+n.title} onClick={()=>activate(n)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(n)}}}><circle cx={n.x} cy={n.y} r="21" className={'evo-star evo-star-'+n.kind}/><circle cx={n.x} cy={n.y} r="31" className="evo-star-halo"/><text x={n.x} y={n.y+43} textAnchor="middle">{n.title.length>20?n.title.slice(0,18)+'…':n.title}</text><title>{n.detail} · {n.title}</title></g>)}
        {!nodes.length&&<text x="380" y="240" textAnchor="middle" className="evo-empty-svg">Add notes, reading items and goals to populate your constellation.</text>}
      </g>
    </svg>
  </section>;
}

export function SecondBrainCommandWorkspace() {
  return <div className="evo-mode-page evo-brain">
    <header className="evo-mode-heading"><div><span className="evo-kicker">SECOND BRAIN / KNOWLEDGE SYSTEM</span><h1>Connect the <em>thinking.</em></h1><p>A private map of ideas, reflection and evidence. Follow a thought wherever it leads.</p></div></header>
    <KnowledgeConstellation/>
    <section className="evo-panel"><div className="evo-section-heading"><div><span className="evo-kicker">JOURNAL / KNOWLEDGE VAULT</span><h2>Write to understand.</h2></div><span>PRIVATE EDITORIAL SPACE</span></div><SecondBrainVault/></section>
    <section className="evo-panel"><div className="evo-section-heading"><div><span className="evo-kicker">THEN VS NOW / 365 DAYS</span><h2>Make growth visible.</h2></div></div><EvolutionInstrument/></section>
  </div>;
}
