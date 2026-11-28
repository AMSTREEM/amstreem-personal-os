import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { OmniCommand } from './OmniCommand';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Activity, BookOpen, BrainCircuit, CalendarDays, ChevronDown, CircleHelp, Compass, GraduationCap, Heart, History, House, ListChecks, MoonStar, MoreHorizontal, PanelRight, Pin, Settings2, ShieldCheck, Target, X } from 'lucide-react';
import './v2-shell.css';
import { LensProvider } from '../kernel/lens';
import '../kernel/lens.css';

type SpineItem = { id: string; label: string; to: string; icon: React.ComponentType<{size?:number;strokeWidth?:number}>; hint?: string };
const primary: SpineItem[] = [
  { id: 'today', label: 'Today', to: '/v2/today', icon: House, hint: 'Your day, in focus' },
  { id: 'lattice', label: 'Lattice', to: '/v2/lattice', icon: Target, hint: 'Goals and connected work' },
  { id: 'intelligence', label: 'Intelligence', to: '/v2/intelligence', icon: BrainCircuit, hint: 'Think through a decision' },
  { id: 'plan', label: 'Plan', to: '/v2/plan', icon: CalendarDays, hint: 'Your time and commitments' }
];
const secondary: SpineItem[] = [
  { id: 'habits', label: 'Habits', to: '/v2/habits', icon: Heart },
  { id: 'learning', label: 'Learning', to: '/v2/learning', icon: GraduationCap },
  { id: 'growth', label: 'Growth', to: '/v2/growth', icon: Activity },
  { id: 'values', label: 'Values', to: '/v2/values', icon: MoonStar },
  { id: 'airlock', label: 'Airlock', to: '/v2/airlock', icon: ShieldCheck },
  { id: 'my-world', label: 'My World', to: '/v2/my-world', icon: History }
];
const mobileDock = primary;

function Orb({ state, count, onClick }: { state: 'idle'|'thinking'|'proposal'; count: number; onClick: () => void }) {
  return <button type="button" className={`v2-orb v2-orb--${state}`} onClick={onClick} aria-label={state === 'proposal' ? `${count} proposals waiting` : state === 'thinking' ? 'Intelligence is thinking' : 'Open activity and proposals'}>
    <span className="v2-orb__core" aria-hidden="true"/>{count > 0 && <span className="v2-orb__count">{count}</span>}
  </button>;
}

function SpineLink({ item, active, expanded, onNavigate }: { item: SpineItem; active: boolean; expanded: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  const [magnet, setMagnet] = useState({ x: 0, y: 0, scale: 1 });
  const reduced = useReducedMotion();
  const handleMove = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (reduced || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    const strength = Math.max(0, 1 - distance / 48);
    setMagnet({ x: (dx / 48) * 4 * strength, y: (dy / 48) * 4 * strength, scale: 1 + .06 * strength });
  };
  return <NavLink to={item.to} end onClick={onNavigate} onPointerMove={handleMove} onPointerLeave={() => setMagnet({x:0,y:0,scale:1})}
    className={({isActive}) => 'v2-spine__link' + (active || isActive ? ' is-active' : '')} aria-label={item.label} title={!expanded ? item.label : undefined}>
    {active && <motion.span layoutId="spine-thread" initial={{scaleY:1.6}} animate={{scaleY:1}} className="v2-spine__thread" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
    <motion.span className="v2-spine__icon" animate={magnet} transition={{ type:'spring', stiffness:420, damping:34 }}><Icon size={20} strokeWidth={1.5}/></motion.span>
    <span className="v2-spine__label">{item.label}</span>
    {item.hint && <span className="v2-spine__hint">{item.hint}</span>}
  </NavLink>;
}

function NativeTransition({ children, fallbackKey }: { children: React.ReactNode; fallbackKey: string }) {
  const Native = (React as unknown as { ViewTransition?: React.ComponentType<{children?:React.ReactNode}> }).ViewTransition;
  if (Native) return React.createElement(Native, null, children);
  return <motion.div key={fallbackKey} className="v2-stage__transition" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.2,ease:[.16,1,.3,1]}}>{children}</motion.div>;
}

export function V2Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [contextOpen, setContextOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [snap, setSnap] = useState<18|50|92>(18);
  const [moreOpen, setMoreOpen] = useState(false);
  const [orbState, setOrbState] = useState<'idle'|'thinking'|'proposal'>('idle');
  const [orbCount, setOrbCount] = useState(0);
  const [omniPreview, setOmniPreview] = useState<{mode:'go'|'do'|'ask';query:string;title:string;detail:string;destructive:boolean}|null>(null);
  const [airlockProposal, setAirlockProposal] = useState<{verb:string;scope:string|null}|null>(null);
  const insightAvailability = useQuery({queryKey:['step13','rhythm'],queryFn:()=>api<{dataDays:number}>('/insights/rhythm'),staleTime:60000});
  const dataDays = insightAvailability.data?.dataDays ?? 0;
  const availableSecondary = useMemo(()=>[...secondary,...(dataDays>=7?[{id:'insights',label:'Insights',to:'/v2/insights',icon:Activity}]:[])],[dataDays]);
  const pendingProposalCount = useQuery({queryKey:['airlock','pending-count'],queryFn:async()=>{
    const {count,error}=await (supabase as any).from('proposals').select('id',{count:'exact',head:true}).eq('status','pending');
    if(error)throw error;return count||0;
  },refetchInterval:30000});
  useEffect(()=>{if(pendingProposalCount.data!==undefined){setOrbCount(pendingProposalCount.data);setOrbState(pendingProposalCount.data>0?'proposal':'idle');}},[pendingProposalCount.data]);
  const handleOmniPreview = useCallback((value:{mode:'go'|'do'|'ask';query:string;title:string;detail:string;destructive:boolean}|null) => {
    setOmniPreview(value);
    if (value) { setContextOpen(true); setSnap(50); }
  }, []);
  useEffect(() => {
    const onOrbState = (event: Event) => {
      const detail = (event as CustomEvent<{state?: 'idle'|'thinking'|'proposal'; count?: number}>).detail;
      if (!detail || !['idle','thinking','proposal'].includes(detail.state || '')) return;
      setOrbState(detail.state!);
      setOrbCount(detail.state === 'proposal' ? Math.max(0, Math.floor(detail.count || 0)) : 0);
    };
    const onProposal = (event: Event) => {
      const detail = (event as CustomEvent<{verb?:string;scope?:string|null}>).detail;
      if (!detail?.verb) return;
      setAirlockProposal({verb:detail.verb,scope:detail.scope ?? null});
      setOrbState('proposal');
      setOrbCount(count => count + 1);
      setContextOpen(true);
      setSnap(50);
    };
    const onLatticeFocus = () => { setContextOpen(true); setSnap(50); };
    window.addEventListener('amstreem:orb-state', onOrbState);
    window.addEventListener('amstreem:airlock-proposal', onProposal);
    window.addEventListener('amstreem:lattice-focus', onLatticeFocus);
    return () => {
      window.removeEventListener('amstreem:orb-state', onOrbState);
      window.removeEventListener('amstreem:airlock-proposal', onProposal);
      window.removeEventListener('amstreem:lattice-focus', onLatticeFocus);
    };
  }, []);
  const sheetStart = useRef<number|null>(null);
  const reduced = useReducedMotion();
  const current = useMemo(() => [...primary,...availableSecondary].find(item => item.to === location.pathname) || primary[0], [location.pathname, availableSecondary]);
  const snapTo = (value: 18|50|92) => { setSnap(value); setContextOpen(value !== 18); };
  const onSheetStart = (event: React.PointerEvent<HTMLDivElement>) => { sheetStart.current = event.clientY; };
  const onSheetEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (sheetStart.current === null) return;
    const delta = sheetStart.current - event.clientY;
    sheetStart.current = null;
    if (Math.abs(delta) < 32) return;
    if (delta > 0) snapTo(snap === 18 ? 50 : 92);
    else snapTo(snap === 92 ? 50 : 18);
  };
  const navigateMore = () => setMoreOpen(false);
  return <LensProvider><div className="v2-shell" data-motion={reduced ? 'reduced' : 'full'}>
    <aside className={`v2-spine${pinned ? " is-pinned" : ""}`} aria-label="Primary navigation">
      <Link to="/v2/today" className="v2-brand" aria-label="Amstreem home"><span className="v2-brand__mark">a</span><span className="v2-brand__word">AMSTREEM<small>PERSONAL OS</small></span></Link>
      <button type="button" className="v2-spine__pin" aria-label={pinned ? "Unpin navigation" : "Pin navigation open"} aria-pressed={pinned} onClick={() => setPinned(value => !value)}><Pin size={14}/></button>
      <div className="v2-spine__section-label">WORKSPACE</div>
      <nav className="v2-spine__nav">{primary.map(item => <SpineLink key={item.id} item={item} active={current.id===item.id} expanded={false}/>)}</nav>
      <div className="v2-spine__section-label v2-spine__section-label--secondary">YOUR WORLD</div>
      <nav className="v2-spine__nav">{availableSecondary.map(item => <SpineLink key={item.id} item={item} active={current.id===item.id} expanded={false}/>)}</nav>
      <div className="v2-spine__bottom">
        <SpineLink item={{id:'settings',label:'Settings',to:'/settings',icon:Settings2}} active={false} expanded={false}/>
        <Orb state={orbState} count={orbCount} onClick={() => navigate("/v2/airlock")}/>
      </div>
    </aside>

    <div className="v2-workspace">
      <header className="v2-topbar">
        <div className="v2-topbar__title"><span className="v2-eyebrow">AMSTREEM / WORKSPACE</span><h1>{current.label}</h1></div>
        <OmniCommand onPreview={handleOmniPreview}/>
        <div className="v2-topbar__actions"><span className="v2-scope">Scope: <b>Portfolio</b></span><button type="button" className="v2-icon-button" aria-label="Open context panel" aria-expanded={contextOpen} onClick={() => snapTo(contextOpen?18:50)}><PanelRight size={18}/></button></div>
      </header>

      <div className="v2-content">
        <main className="v2-stage" aria-label={current.label + ' module'}>
          <NativeTransition fallbackKey={location.pathname}><Outlet/></NativeTransition>
        </main>
        <AnimatePresence initial={false}>
          {contextOpen && <motion.aside className="v2-context v2-context--desktop" aria-label="Context panel" initial={{width:0,opacity:0}} animate={{width:360,opacity:1}} exit={{width:0,opacity:0}} transition={{duration:.22,ease:[.16,1,.3,1]}}>
            <ContextContents label={current.label} preview={omniPreview} proposal={airlockProposal}/>
          </motion.aside>}
        </AnimatePresence>
      </div>
      <footer className="v2-footer"><span><i/> PRIVATE BY DESIGN</span><span>SPINE <b>CONNECTED</b></span></footer>
    </div>

    <nav className="v2-mobile-dock" aria-label="Main navigation">
      {mobileDock.map(item => { const Icon=item.icon; return <NavLink key={item.id} to={item.to} className={({isActive})=>'v2-mobile-dock__item'+(isActive?' is-active':'')}><Icon size={20} strokeWidth={1.7}/><span>{item.label}</span></NavLink>; })}
      <button type="button" className={'v2-mobile-dock__item'+(moreOpen?' is-active':'')} onClick={()=>setMoreOpen(v=>!v)} aria-expanded={moreOpen}><MoreHorizontal size={20}/><span>More</span></button>
    </nav>
    <AnimatePresence>{moreOpen && <><motion.button className="v2-more-scrim" aria-label="Close More" onClick={()=>setMoreOpen(false)} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}/><motion.div className="v2-more-menu" initial={{y:16,opacity:0}} animate={{y:0,opacity:1}} exit={{y:16,opacity:0}}>{secondary.map(item=>{const Icon=item.icon;return <Link key={item.id} to={item.to} onClick={navigateMore}><Icon size={18}/>{item.label}</Link>})}<Link to="/settings" onClick={navigateMore}><Settings2 size={18}/>Settings</Link></motion.div></>}</AnimatePresence>

    <section className="v2-context-sheet" data-snap={snap} aria-label="Context sheet">
      <div className="v2-context-sheet__handle" onPointerDown={onSheetStart} onPointerUp={onSheetEnd} onClick={()=>snapTo(snap===18?50:snap===50?92:18)} role="button" tabIndex={0} aria-label="Resize context sheet" onKeyDown={event=>{if(event.key==='ArrowUp')snapTo(snap===18?50:92);if(event.key==='ArrowDown')snapTo(snap===92?50:18);}}><span/><small>{snap}%</small></div>
      <div className="v2-context-sheet__snap" aria-label="Context sheet size">{([18,50,92] as const).map(value=><button type="button" key={value} aria-pressed={snap===value} onClick={()=>snapTo(value)}>{value}%</button>)}</div>
      <ContextContents label={current.label}/>
    </section>
  </div></LensProvider>;
}

function ContextContents({label,preview,proposal}:{label:string;preview?:{mode:'go'|'do'|'ask';query:string;title:string;detail:string;destructive:boolean}|null;proposal?:{verb:string;scope:string|null}|null}) {
  return <div className="v2-context__inner">
    <div className="v2-context__head"><div><span className="v2-eyebrow">CONTEXT</span><h2>In focus</h2></div><button type="button" className="v2-icon-button" aria-label="Context help"><CircleHelp size={17}/></button></div>
    <div className="v2-context__card"><span className="v2-context__overline">CURRENT MODULE</span><strong>{label}</strong><p>Your workspace context will appear here as you select items and move through your work.</p></div>
    {preview && <div className="v2-context__card v2-context__preview" aria-live="polite"><span className="v2-context__overline">{preview.mode.toUpperCase()} / LIVE PREVIEW</span><strong>{preview.title}</strong><p>{preview.detail}</p>{preview.query && <small>{preview.query}</small>}{preview.destructive && <b className="v2-context__proposal-note">Will create an Airlock proposal — nothing executes here.</b>}</div>}
    {proposal && <div className="v2-context__card v2-context__proposal" aria-live="polite"><span className="v2-context__overline">AIRLOCK / PENDING PROPOSAL</span><strong>{proposal.verb}</strong><p>Held for review. No change has been made to your workspace.</p></div>}
    <div className="v2-context__section"><span className="v2-eyebrow">EPISTEMIC INK</span><div className="v2-context__ink"><span className="is-observed">▤ Observed</span><span className="is-suspected">? Suspected</span><span className="is-recommended">› Recommended</span></div></div>
    <div className="v2-context__section"><span className="v2-eyebrow">LINEAGE</span><div className="v2-context__lineage"><i/><span>Choose an item to reveal its connections.</span></div></div>
  </div>;
}
