import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAtlasGoals } from '../v2/atlasData';
import { SecondBrainVault } from '../v2/SecondBrainVault';
import { EvolutionInstrument } from '../v2/EvolutionInstrument';

type Note = { id:number; title:string; body:string };
type Reading = { id:number; title:string; author?:string; status:string; item_type:string };
type Node = { id:string; title:string; kind:'note'|'book'|'goal'; x:number; y:number; detail:string };

export { StudentCommandWorkspace } from './StudentCommandWorkspaceV2';
export { SecondBrainCommandWorkspace } from './SecondBrainCommandWorkspaceV2';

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
