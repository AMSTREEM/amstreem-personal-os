import { useEffect, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, BookOpen, Brain, CalendarDays, Command, LayoutDashboard, Menu, Settings2, ShieldCheck, Wallet, X } from 'lucide-react';
import { api, json } from '../lib/api';
import { useAtlasSettings } from '../v2/atlasData';

type Mode = 'life-planner' | 'student-os' | 'second-brain';
const modes: { id: Mode; label: string }[] = [
  { id: 'life-planner', label: 'Life Planner' },
  { id: 'student-os', label: 'Student OS' },
  { id: 'second-brain', label: 'Second Brain' }
];
const primary = [
  { to: '/residence', label: 'Command', detail: 'Today and daily rhythm', icon: LayoutDashboard },
  { to: '/database', label: 'Database', detail: 'Tasks, projects and calendar', icon: CalendarDays },
  { to: '/habits-spend', label: 'Habits & Spend', detail: 'Build, resist and track', icon: Wallet },
  { to: '/brain-study', label: 'Brain & Study', detail: 'Notes, journal and recall', icon: Brain },
  { to: '/evolution', label: 'Evolution', detail: 'Your living progress record', icon: Activity }
];
export function AtlasShellV3() {
  const settings = useAtlasSettings();
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickText, setQuickText] = useState('');
  const mode = (settings.data?.workspace_mode || 'life-planner') as Mode;
  const religion = (settings.data?.religion || settings.data?.faith_tradition || 'none').toLowerCase();
  const isIslam = religion === 'islam';
  const immersive = location.pathname === '/quran';
  const changeMode = async (next: Mode) => {
    if (next === mode) return;
    await api('/settings', json('PATCH', { workspace_mode: next }));
    await client.invalidateQueries({ queryKey: ['settings'] });
    navigate('/residence');
  };
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setQuickOpen(value => !value); }
      if (event.key === 'Escape') { setQuickOpen(false); setMobileOpen(false); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const capture = async (event: FormEvent) => {
    event.preventDefault();
    const title = quickText.trim();
    if (!title) return;
    await api('/tasks', json('POST', { title, category: 'Personal', priority: 2 }));
    await client.invalidateQueries({ queryKey: ['tasks'] });
    setQuickText('');
    setQuickOpen(false);
    navigate('/database');
  };
  const mobileItems = isIslam
    ? [primary[0], primary[1], primary[3], { to: '/quran', label: 'Qur’an', detail: 'Mushaf', icon: BookOpen }]
    : primary.slice(0, 4);
  if (immersive) return <div className="atlas-v3-immersive"><Outlet /></div>;
  return <div className="atlas-v3-shell" data-workspace-mode={mode}>
    <aside className={'atlas-v3-rail' + (mobileOpen ? ' is-open' : '')}>
      <div className="atlas-v3-brand">
        <img src="/assets/brand/amstreem-symbol.svg" alt="" />
        <span><b>AMSTREEM ATLAS</b><small>PRIVATE WORKSPACE</small></span>
        <button className="atlas-v3-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18}/></button>
      </div>
      <div className="atlas-v3-lens">
        <span className="atlas-v3-label">WORKSPACE LENS</span>
        <div className="atlas-v3-segment" role="group" aria-label="Workspace mode">
          {modes.map(item => <button key={item.id} type="button" aria-pressed={mode === item.id} className={mode === item.id ? 'is-active' : ''} onClick={() => void changeMode(item.id)}>{item.label}</button>)}
        </div>
      </div>
      <span className="atlas-v3-label atlas-v3-nav-label">YOUR WORKSPACE</span>
      <nav className="atlas-v3-navigation" aria-label="Main navigation">
        {primary.map(item => { const Icon = item.icon; return <NavLink key={item.to} to={item.to} className={({isActive}) => 'atlas-v3-nav-item' + (isActive ? ' is-active' : '')}><Icon size={18}/><span><b>{item.label}</b><small>{item.detail}</small></span></NavLink>; })}
      </nav>
      {isIslam && <div className="atlas-v3-quran-pin"><NavLink to="/quran" className={({isActive}) => 'atlas-v3-nav-item atlas-v3-quran-link' + (isActive ? ' is-active' : '')}><BookOpen size={18}/><span><b>Qur’an</b><small>Mushaf reader</small></span></NavLink></div>}
      <div className="atlas-v3-rail-bottom">
        <div className="atlas-v3-private"><ShieldCheck size={15}/><span>Private by design</span></div>
        <button className="atlas-v3-settings-link" onClick={() => navigate('/settings')}><Settings2 size={17}/> Settings</button>
        <span className="atlas-v3-version">AMSTREEM ATLAS <i>·</i> YOUR PERSONAL COMMAND CENTRE</span>
      </div>
    </aside>
    {mobileOpen && <button className="atlas-v3-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/>}
    <div className="atlas-v3-main">
      <header className="atlas-v3-topbar">
        <button className="atlas-v3-menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19}/></button>
        <div className="atlas-v3-breadcrumb"><span>ATLAS</span><i>/</i><b>{primary.find(item => item.to === location.pathname)?.label || (location.pathname === '/settings' ? 'Settings' : location.pathname === '/focus' ? 'Focus' : location.pathname === '/goals' ? 'Goals' : 'Workspace')}</b></div>
        <div className="atlas-v3-top-actions">
          <span className="atlas-v3-private-desktop"><i/> PRIVATE</span>
          <button className="atlas-v3-command-button" onClick={() => setQuickOpen(true)}><Command size={15}/><span>Quick capture</span><kbd>⌘ K</kbd></button>
          <button className="atlas-v3-icon-button" onClick={() => navigate('/settings')} aria-label="Settings"><Settings2 size={17}/></button>
        </div>
      </header>
      <main className="atlas-v3-stage"><Outlet /></main>
    </div>
    <nav className="atlas-v3-mobile-dock" aria-label="Workspace shortcuts">
      {mobileItems.map(item => { const Icon = item.icon; return <NavLink key={item.to} to={item.to} className={({isActive}) => 'atlas-v3-dock-item' + (isActive ? ' is-active' : '')}><Icon size={19}/><span>{item.label}</span></NavLink>; })}
    </nav>
    {quickOpen && <div className="atlas-v3-command-overlay" onMouseDown={event => { if (event.target === event.currentTarget) setQuickOpen(false); }}>
      <form className="atlas-v3-command-modal" onSubmit={capture}><div className="atlas-v3-command-heading"><Command size={18}/><span>Quick capture</span><button type="button" onClick={() => setQuickOpen(false)}>Esc</button></div><input autoFocus value={quickText} onChange={event => setQuickText(event.target.value)} placeholder="Capture a task or next action…"/><footer><span>Saved to your shared task database</span><button disabled={!quickText.trim()} type="submit">Add to Atlas <span>↵</span></button></footer></form>
    </div>}
  </div>;
}
