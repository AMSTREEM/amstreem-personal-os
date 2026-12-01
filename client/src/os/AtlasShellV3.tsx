import { useEffect, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Activity, BookOpen, Brain, CalendarDays, Command, LayoutDashboard, Menu, Palette, Settings2, ShieldCheck, Wallet, X } from 'lucide-react';
import { motion } from 'motion/react';
import { api, json } from '../lib/api';
import { todayKey, useAtlasHabits, useAtlasProjects, useAtlasSettings, useAtlasTasks } from '../v2/atlasData';
import { AtlasCompanionRail } from './AtlasCompanionRail';
import '../styles/evolution-os.css';
import '../styles/atlas-architecture.css';

type Mode = 'life-planner' | 'student-os' | 'second-brain';
type CaptureKind = 'task' | 'project' | 'expense' | 'note' | 'habit' | 'exam';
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
  const [quickKind, setQuickKind] = useState<CaptureKind>('task');
  const [quickArea, setQuickArea] = useState('Personal');
  const [quickDue, setQuickDue] = useState(todayKey());
  const [quickProjectId, setQuickProjectId] = useState('');
  const [quickStatus, setQuickStatus] = useState('todo');
  const [quickDetail, setQuickDetail] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const tasks = useAtlasTasks();
  const habits = useAtlasHabits();
  const projects = useAtlasProjects();
  const taskRows = tasks.data || [];
  const habitRows = (habits.data || []).filter(item => !item.is_bad && item.kind !== 'eliminate' && item.habit_type !== 'bad' && item.type !== 'bad');
  const momentumTotal = taskRows.length + habitRows.length;
  const momentum = momentumTotal ? Math.round((taskRows.filter(item => !!item.done).length + habitRows.filter(item => !!(item.completed || item.done)).length) / momentumTotal * 100) : 0;
  const openCapture = (kind: CaptureKind) => { setQuickKind(kind); setQuickText(''); setQuickDetail(''); setQuickAmount(''); setQuickArea(kind === 'expense' ? 'Food' : kind === 'exam' ? 'General' : 'Personal'); setQuickDue(todayKey()); setQuickProjectId(''); setQuickStatus('todo'); setQuickOpen(true); };
  const mode = (settings.data?.workspace_mode || 'life-planner') as Mode;
  const religion = (settings.data?.religion || settings.data?.faith_tradition || 'none').toLowerCase();
  const isIslam = religion === 'islam';
  const activeTheme = localStorage.getItem('atlas_theme') || settings.data?.theme || 'onyx-contrast';
  const immersive = location.pathname === '/quran';
  const cycleTheme = async () => {
    const themeIds = ['onyx-contrast','warm-alabaster','spacex-telemetry','nocturne-violet','crimson-velvet','midnight-bloom','afterglow-amber','rose-gold','steel-sky'];
    const backgrounds: Record<string,string> = { 'onyx-contrast':'#0C0C0B','warm-alabaster':'#F8F7F2','spacex-telemetry':'#05070A','nocturne-violet':'#0E0B1D','crimson-velvet':'#14060A','midnight-bloom':'#0A0A1F','afterglow-amber':'#1A082E','rose-gold':'#FFF4EC','steel-sky':'#F1F5F9' };
    const next = themeIds[(themeIds.indexOf(activeTheme) + 1) % themeIds.length];
    const root = document.documentElement;
    root.setAttribute('data-theme', next);
    root.style.backgroundColor = backgrounds[next];
    root.style.colorScheme = ['warm-alabaster','rose-gold','steel-sky'].includes(next) ? 'light' : 'dark';
    localStorage.setItem('atlas_theme', next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', backgrounds[next]);
    if (next !== 'steel-sky') await api('/settings', json('PATCH', { theme: next }));
    await client.invalidateQueries({ queryKey: ['settings'] });
  };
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
    if (quickKind === 'expense') {
      if (!Number(quickAmount) || Number(quickAmount) <= 0) return;
      await api('/expenses', json('POST', { amount: Number(quickAmount), category: quickArea, note: title, date: quickDue || todayKey() }));
      await client.invalidateQueries({ queryKey: ['expenses'] });
      navigate('/habits-spend');
    } else {
      if (!title) return;
      if (quickKind === 'task') { const created = await api<{id:number}>('/tasks', json('POST', { title, category: quickArea, due_date: quickDue || null, project_id: quickProjectId ? Number(quickProjectId) : null, priority: 2 })); if (quickStatus === 'completed') await api('/tasks/' + created.id, json('PATCH', { done: true })); await client.invalidateQueries({ queryKey: ['tasks'] }); navigate('/database'); }
      if (quickKind === 'project') { await api('/projects', json('POST', { title, description: quickDetail, target_date: quickDue || null })); await client.invalidateQueries({ queryKey: ['projects'] }); navigate('/database'); }
      if (quickKind === 'note') { await api('/notes', json('POST', { title, body: quickDetail })); await client.invalidateQueries({ queryKey: ['notes'] }); navigate('/brain-study?tab=notes'); }
      if (quickKind === 'habit') { await api('/habits', json('POST', { title })); await client.invalidateQueries({ queryKey: ['habits'] }); navigate('/habits-spend'); }
      if (quickKind === 'exam') { await api('/learning/paths', json('POST', { title, subject: quickArea, target_date: quickDue || null })); await client.invalidateQueries({ queryKey: ['learning-paths'] }); navigate('/brain-study'); }
    }
    setQuickText(''); setQuickDetail(''); setQuickAmount(''); setQuickOpen(false);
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
      <span className="atlas-v3-label atlas-v3-nav-label">YOUR WORKSPACE</span>
      <nav className="atlas-v3-navigation" aria-label="Main navigation">
        {primary.map(item => { const Icon = item.icon; return <NavLink key={item.to} to={item.to} className={({isActive}) => 'atlas-v3-nav-item' + (isActive ? ' is-active' : '')}><Icon size={18}/><span><b>{item.label}</b><small>{item.detail}</small></span></NavLink>; })}
      </nav>
      <section className="atlas-v3-quick-actions" aria-label="Quick capture"><span className="atlas-v3-label">QUICK CAPTURE</span>
        <div><button onClick={() => openCapture('task')}>+ New Task</button><button onClick={() => openCapture('project')}>+ Project</button><button onClick={() => openCapture('expense')}>+ Expense</button><button onClick={() => openCapture('note')}>+ Note</button><button onClick={() => openCapture('habit')}>+ Habit</button><button onClick={() => openCapture('exam')}>+ Exam</button></div>
      </section>
      <section className="atlas-v3-para-nav"><span className="atlas-v3-label">P.A.R.A.</span><button onClick={() => navigate('/brain-study?tab=notes')}>Inbox & Notes</button><button onClick={() => navigate('/database')}>Projects & Areas</button><button onClick={() => navigate('/brain-study?tab=library')}>Resources & Library</button><button onClick={() => navigate('/brain-study?tab=archives')}>Archives</button></section>
      {isIslam && <div className="atlas-v3-quran-pin"><NavLink to="/quran" className={({isActive}) => 'atlas-v3-nav-item atlas-v3-quran-link' + (isActive ? ' is-active' : '')}><BookOpen size={18}/><span><b>Qur’an</b><small>Mushaf reader</small></span></NavLink></div>}
      <div className="atlas-v3-rail-bottom">
        <div className="atlas-v3-momentum"><div style={{background: 'conic-gradient(var(--accent) ' + momentum + '%, var(--line) 0)'}}><span>{momentum}%</span></div><span><b>Momentum</b><small>{taskRows.filter(item => !!item.done).length} tasks · {habitRows.filter(item => !!(item.completed || item.done)).length} habits</small></span></div>
        <div className="atlas-v3-private"><ShieldCheck size={15}/><span>Private by design</span></div>
        <button className="atlas-v3-settings-link" onClick={() => navigate('/settings')}><Settings2 size={17}/> Settings</button>
        <span className="atlas-v3-version">AMSTREEM ATLAS <i>·</i> YOUR PERSONAL COMMAND CENTRE</span>
      </div>
    </aside>
    {mobileOpen && <button className="atlas-v3-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/>}
    <div className="atlas-v3-main">
      <header className="atlas-v3-topbar">
        <button className="atlas-v3-menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19}/></button>
        <div className="atlas-v3-topbar-brand"><img src="/assets/brand/amstreem-symbol.svg" alt=""/><b>AMSTREEM ATLAS</b></div>
        <div className="atlas-v3-topbar-modes" role="group" aria-label="Workspace mode">
          {modes.map(item => <button key={item.id} type="button" aria-label={item.label} aria-pressed={mode === item.id} className={'atlas-v3-topbar-mode' + (mode === item.id ? ' is-active' : '')} onClick={() => void changeMode(item.id)}>
            {mode === item.id && <motion.span className="atlas-v3-mode-highlight" layoutId="atlas-workspace-mode-pill" transition={{ type: 'spring', stiffness: 430, damping: 34 }}/>} 
            <span className="atlas-mode-desktop">{item.label}</span><span className="atlas-mode-mobile">{item.id === 'life-planner' ? 'Life' : item.id === 'student-os' ? 'Student' : 'Brain'}</span>
          </button>)}
          <button type="button" aria-label="Finance and SyncSpend" aria-pressed={location.pathname === '/habits-spend'} className={'atlas-v3-topbar-mode atlas-v3-spend-mode' + (location.pathname === '/habits-spend' ? ' is-active' : '')} onClick={() => navigate('/habits-spend')}><span className="atlas-mode-desktop">Finance</span><span className="atlas-mode-mobile">Spend</span></button>
        </div>
        <div className="atlas-v3-top-actions">
          {isIslam && <button className="atlas-v3-icon-button atlas-v3-quran-top" onClick={() => navigate('/quran')} aria-label="Open Qur’an Mushaf" title="Qur’an"><BookOpen size={16}/><span>Qur’an</span></button>}
          <button className="atlas-v3-command-button" onClick={() => openCapture('task')} aria-label="Quick search and capture" title="Quick search · ⌘K"><Command size={15}/><span>Search</span><kbd>⌘ K</kbd></button>
          <button className="atlas-v3-icon-button" onClick={() => void cycleTheme()} aria-label="Switch theme" title={'Theme: ' + activeTheme}><Palette size={16}/></button>
          <button className="atlas-v3-icon-button" onClick={() => navigate('/settings')} aria-label="Settings"><Settings2 size={17}/></button>
        </div>
      </header>
      <div className="atlas-v3-content-grid">
        <main className="atlas-v3-stage"><Outlet /></main>
        <AtlasCompanionRail />
      </div>
    </div>
    <button className="atlas-v3-mobile-capture" aria-label="Create new item" onClick={() => openCapture('task')}>+</button>
    <nav className="atlas-v3-mobile-dock" aria-label="Workspace shortcuts">
      {mobileItems.map(item => { const Icon = item.icon; return <NavLink key={item.to} to={item.to} className={({isActive}) => 'atlas-v3-dock-item' + (isActive ? ' is-active' : '')}><Icon size={19}/><span>{item.label}</span></NavLink>; })}
    </nav>
    {quickOpen && <div className="atlas-v3-command-overlay" onMouseDown={event => { if (event.target === event.currentTarget) setQuickOpen(false); }}>
      <form className="atlas-v3-command-modal atlas-v3-property-sheet" onSubmit={capture}>
        <div className="atlas-v3-command-heading"><Command size={18}/><span>New {quickKind === 'exam' ? 'exam / course' : quickKind}</span><button type="button" onClick={() => setQuickOpen(false)}>Esc</button></div>
        {quickKind === 'expense' ? <input autoFocus type="number" min="1" inputMode="decimal" value={quickAmount} onChange={event => setQuickAmount(event.target.value)} placeholder="Amount (₦)"/> : <input autoFocus value={quickText} onChange={event => setQuickText(event.target.value)} placeholder={quickKind === 'exam' ? 'Exam or course title' : quickKind === 'note' ? 'Note title' : 'What would you like to capture?'}/>}
        {(quickKind === 'task' || quickKind === 'project' || quickKind === 'note' || quickKind === 'exam') && <input value={quickDetail} onChange={event => setQuickDetail(event.target.value)} placeholder={quickKind === 'note' ? 'Start with a thought…' : quickKind === 'project' ? 'Project description (optional)' : 'Details (optional)'}/>}
        {quickKind === 'task' && <><label className="atlas-v3-property-field">Status<select value={quickStatus} onChange={event => setQuickStatus(event.target.value)}><option value="todo">To do</option><option value="completed">Completed</option></select></label><label className="atlas-v3-property-field">Project<select value={quickProjectId} onChange={event => setQuickProjectId(event.target.value)}><option value="">No project</option>{(projects.data || []).map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label></>}
        {(quickKind === 'task' || quickKind === 'expense' || quickKind === 'exam') && <input value={quickArea} onChange={event => setQuickArea(event.target.value)} placeholder={quickKind === 'exam' ? 'Subject / Area' : 'Area / category'}/>}
        {(quickKind === 'task' || quickKind === 'project' || quickKind === 'expense' || quickKind === 'exam') && <label className="atlas-v3-property-field">{quickKind === 'exam' ? 'Exam date' : quickKind === 'expense' ? 'Transaction date' : 'Due date'}<input type="date" value={quickDue} onChange={event => setQuickDue(event.target.value)}/></label>}
        <footer><span>Stored in your existing Atlas workspace</span><button disabled={quickKind === 'expense' ? !Number(quickAmount) : !quickText.trim()} type="submit">Save to Atlas <span>↵</span></button></footer>
      </form>
    </div>}
  </div>;
}
