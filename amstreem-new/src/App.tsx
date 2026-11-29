import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import AuthScreen from './components/AuthScreen';
const IntelligenceScreen = lazy(() => import('./components/IntelligenceScreen'));
const ContextOverview = lazy(() => import('./components/ContextOverview'));
const ContextConnections = lazy(() => import('./components/ContextConnections'));
const IntelligenceChat = lazy(() => import('./components/IntelligenceChat'));
const LifeWorkspace = lazy(() => import('./components/LifeWorkspace'));
const TodayBrief = lazy(() => import('./components/TodayBrief'));
const PlanningWorkspace = lazy(() => import('./components/PlanningWorkspace'));
const HabitTracker = lazy(() => import('./components/HabitTracker'));
const InsightsDashboard = lazy(() => import('./components/InsightsDashboard'));
const MemoryHistory = lazy(() => import('./components/MemoryHistory'));
const PersonalTimeline = lazy(() => import('./components/PersonalTimeline'));
const PrivacySettings = lazy(() => import('./components/PrivacySettings'));
const Onboarding = lazy(() => import('./components/Onboarding'));
const ActionCenter = lazy(() => import('./components/ActionCenter'));
const IntelligenceActionBridge = lazy(() => import('./components/IntelligenceActionBridge'));
import { isSupabaseConfigured, supabase, type MemoryRow } from './lib/supabase';
import { Orb } from './design/primitives';
import { ContextLensProvider, useLensTarget } from './design/ContextLens';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Atom, Bookmark, CalendarDays,
  Check, CheckCircle2, ChevronDown, CircleHelp, Command, Compass, Feather, Folder,
  Layers3, Lightbulb, Menu, Plus, Search, Send, Sparkles, Sprout, Trash2, X, Download, Pencil, Settings2
} from 'lucide-react';

type MemoryType = MemoryRow['memory_type'];
type Note = { id: string; text: string; createdAt: number; reviewedAt: number | null; memoryType: MemoryType; source: MemoryRow['source'] };
const memoryTypes: { value: MemoryType; label: string }[] = [{ value: 'fact', label: 'Fact' }, { value: 'preference', label: 'Preference' }, { value: 'goal', label: 'Goal' }, { value: 'project', label: 'Project' }, { value: 'experience', label: 'Experience' }, { value: 'other', label: 'Other' }];
type Section = 'Today' | 'Intelligence' | 'My world' | 'Projects' | 'Plan' | 'Habits' | 'Insights' | 'Activity' | 'Actions' | 'Settings';
const quickThemes = [{id:'aurum',label:'Aurum'},{id:'ember',label:'Ember'},{id:'abyss',label:'Abyss'},{id:'verdant',label:'Verdant'},{id:'rose-dusk',label:'Rose Dusk'},{id:'parchment',label:'Parchment'},{id:'porcelain',label:'Porcelain'},{id:'sage-paper',label:'Sage Paper'},{id:'blush-linen',label:'Blush Linen'},{id:'mist-lavender',label:'Mist Lavender'}] as const;

const navigation: { label: Section; icon: typeof Compass }[] = [
  { label: 'Today', icon: Compass },
  { label: 'Intelligence', icon: Atom },
  { label: 'My world', icon: Layers3 },
  { label: 'Projects', icon: Folder },
  { label: 'Plan', icon: CalendarDays },
  { label: 'Habits', icon: Sprout },
  { label: 'Insights', icon: Lightbulb },
  { label: 'Activity', icon: Activity },
  { label: 'Actions', icon: CheckCircle2 },
  { label: 'Settings', icon: Settings2 }, 
];

const timeLabel = (timestamp: number) => new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
}).format(timestamp);

function Workspace({ user }: { user: User }) {
  const lens = useLensTarget();
  const [lensSelection, setLensSelection] = useState<{ id: string; kind: string; title: string } | null>(null);
  useEffect(() => {
    if (!lens.selected) { setLensSelection(null); return; }
    const target = document.querySelector<HTMLElement>('[data-lens-target="' + CSS.escape(lens.selected) + '"]');
    if (!target) { setLensSelection({ id: lens.selected, kind: 'linked context', title: 'Selected workspace item' }); return; }
    const title = target.querySelector('strong, h2, h3, h4, p')?.textContent?.trim() || target.dataset.lensKind || 'Workspace item';
    setLensSelection({ id: lens.selected, kind: target.dataset.lensKind || 'workspace item', title });
  }, [lens.selected]);
  useEffect(() => { if (lens.selected) setContextOpen(true); }, [lens.selected]);
  const [section, setSection] = useState<Section>(() => { const completed = sessionStorage.getItem('amstreem.onboarding.just-completed') === '1'; sessionStorage.removeItem('amstreem.onboarding.just-completed'); return completed ? 'Projects' : 'Today'; });
  const [enabledModules, setEnabledModules] = useState<string[]>(() => {
    try { const stored = JSON.parse(localStorage.getItem('amstreem.modules.v1') || 'null'); return Array.isArray(stored) ? stored : ['Intelligence', 'Planning', 'Memory Rewind']; }
    catch { return ['Intelligence', 'Planning', 'Memory Rewind']; }
  });
  const visibleNavigation = useMemo(() => navigation.filter(item => {
    const moduleBySection: Partial<Record<Section, string>> = { Intelligence: 'Intelligence', Plan: 'Planning', Habits: 'Habits', Insights: 'Insights', Activity: 'Memory Rewind' };
    const module = moduleBySection[item.label];
    return !module || enabledModules.includes(module);
  }), [enabledModules]);
  useEffect(() => { if (!visibleNavigation.some(item => item.label === section)) setSection('Today'); }, [visibleNavigation, section]);
  const [contextOpen, setContextOpen] = useState(false);
  const [intelligencePrompt, setIntelligencePrompt] = useState('');
  const [draft, setDraft] = useState('');
  const [notes, setNotes] = useState<Note[]>([]);
  const [lensRelations, setLensRelations] = useState<{
    memories: Note[];
    items: { id: string; title: string; kind: string }[];
    claims: { id: string; text: string; state: string; confidence: number | null }[];
  }>({ memories: [], items: [], claims: [] });
  useEffect(() => {
    const client = supabase;
    if (!lens.selected || !client) {
      setLensRelations({ memories: [], items: [], claims: [] });
      return;
    }
    let active = true;
    const loadRelations = async () => {
      const target = document.querySelector<HTMLElement>('[data-lens-target="' + CSS.escape(lens.selected!) + '"]');
      const kind = target?.dataset.lensKind || '';
      if (kind === 'memory') {
        const { data: links } = await client.from('memory_links').select('life_item_id')
          .eq('user_id', user.id).eq('memory_id', lens.selected);
        const ids = (links || []).map(link => link.life_item_id);
        const { data: relatedItems } = ids.length
          ? await client.from('life_items').select('id,title,kind').eq('user_id', user.id).in('id', ids)
          : { data: [] };
        if (active) setLensRelations({ memories: [], items: (relatedItems || []) as { id: string; title: string; kind: string }[], claims: [] });
      } else {
        const [linkResult, claimResult] = await Promise.all([
          client.from('memory_links').select('memory_id').eq('user_id', user.id).eq('life_item_id', lens.selected),
          client.from('claims').select('id,text,state,confidence').eq('user_id', user.id).eq('entity_id', lens.selected).limit(5),
        ]);
        const linkedIds = (linkResult.data || []).map(link => link.memory_id);
        const linkedMemories = notes.filter(note => linkedIds.includes(note.id));
        if (active) setLensRelations({
          memories: linkedMemories,
          items: [],
          claims: (claimResult.data || []) as { id: string; text: string; state: string; confidence: number | null }[],
        });
      }
    };
    void loadRelations();
    return () => { active = false; };
  }, [lens.selected, notes, user.id]);

  const [localNotes, setLocalNotes] = useState<Note[]>(() => { 
    try {
      const saved = window.localStorage.getItem('amstreem.captures.v1');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is { id: number; text: string; createdAt: number } =>
        item && typeof item.id === 'number' && typeof item.text === 'string' && typeof item.createdAt === 'number'
      ).map(item => ({ ...item, id: String(item.id), memoryType: 'other' as MemoryType, source: 'user_created' as const, reviewedAt: null }));
    } catch {
      return [];
    }
  });
  const [captureOpen, setCaptureOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editType, setEditType] = useState<MemoryType>('other');
  const [captureType, setCaptureType] = useState<MemoryType>('other');
  const [memoryFilter, setMemoryFilter] = useState<MemoryType | 'all'>('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheetSnap, setSheetSnap] = useState<'peek'|'half'|'full'>('half');
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandMode, setCommandMode] = useState<'Go'|'Do'|'Ask'>('Go');
  const [commandScope, setCommandScope] = useState<Section | null>(null);
  const [notice, setNotice] = useState('');
  const refreshNotes = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('memories').select('*').order('updated_at', { ascending: false });
    if (error) { setNotice('Could not refresh your context: ' + error.message); return; }
    setNotes((data as MemoryRow[]).map(row => ({ id: row.id, text: row.content, createdAt: new Date(row.created_at).getTime(), reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).getTime() : null, memoryType: row.memory_type, source: row.source })));
  };
  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      if (!supabase) return;
      const { data } = await supabase.schema('public').from('user_settings').select('optional_modules').eq('user_id', user.id).maybeSingle();
      if (!active || !data || !Array.isArray(data.optional_modules)) return;
      setEnabledModules(data.optional_modules);
      localStorage.setItem('amstreem.modules.v1', JSON.stringify(data.optional_modules));
    };
    const onModulesUpdated = (event: Event) => {
      const next = (event as CustomEvent<string[]>).detail;
      if (Array.isArray(next)) setEnabledModules(next);
    };
    window.addEventListener('amstreem:modules-updated', onModulesUpdated);
    void loadSettings();
    const load = async () => {
      const client = supabase;
      if (!client) return;
      const { data, error } = await client.from('memories').select('*').order('updated_at', { ascending: false });
      if (!active) return;
      if (error) { setNotice('Could not load your cloud memories: ' + error.message); return; }
      setNotes((data as MemoryRow[]).map(row => ({ id: row.id, text: row.content, createdAt: new Date(row.created_at).getTime(), reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).getTime() : null, memoryType: row.memory_type, source: row.source })));
    };
    void load();
    return () => { active = false; window.removeEventListener('amstreem:modules-updated', onModulesUpdated); };
  }, [user.id]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(open => !open);
        setContextOpen(true);
        setCommandQuery('');
      }
      if (event.key === 'Escape') setCommandOpen(false);
      if ((event.metaKey || event.ctrlKey) && /^[1-9]$/.test(event.key)) {
        const target = navigation[Number(event.key) - 1];
        if (target) { event.preventDefault(); setSection(target.label); setMenuOpen(false); }
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const visibleNotes = notes.filter(note => (memoryFilter === 'all' || note.memoryType === memoryFilter) && note.text.toLocaleLowerCase().includes(searchQuery.trim().toLocaleLowerCase()));
  const startEditing = (note: Note) => { setEditingId(note.id); setEditDraft(note.text); setEditType(note.memoryType); };
  const confirmMemory = async (id: string) => {
    if (!supabase) return;
    const reviewedAt = new Date();
    const { error } = await supabase.from('memories').update({ reviewed_at: reviewedAt.toISOString() }).eq('id', id);
    if (error) { setNotice('Could not update the review date. Please try again.'); return; }
    setNotes(current => current.map(note => note.id === id ? { ...note, reviewedAt: reviewedAt.getTime() } : note));
    setNotice('Memory confirmed as accurate today.');
    window.setTimeout(() => setNotice(''), 3200);
  };

  const saveEdit = async () => {
    const value = editDraft.trim();
    if (!value || editingId === null || !supabase) return;
    const { error } = await supabase.from('memories').update({ content: value, memory_type: editType }).eq('id', editingId);
    if (error) { setNotice('Could not update this memory: ' + error.message); return; }
    setNotes(current => current.map(note => note.id === editingId ? { ...note, text: value, memoryType: editType } : note));
    setEditingId(null); setEditDraft(''); setNotice('Your cloud memory was updated.');
    window.setTimeout(() => setNotice(''), 3200);
  };
  const exportNotes = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), captures: notes }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = 'amstreem-captures.json'; link.click(); URL.revokeObjectURL(url);
  };

  const removeNote = async (id: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('memories').delete().eq('id', id);
    if (error) { setNotice('Could not delete this memory: ' + error.message); return; }
    setNotes(current => current.filter(note => note.id !== id));
    setNotice('Memory deleted from your account.');
    window.setTimeout(() => setNotice(''), 3200);
  };

  const importLocal = async () => {
    if (!supabase || localNotes.length === 0) return;
    const { error } = await supabase.from('memories').insert(localNotes.map(note => ({ user_id: user.id, content: note.text, memory_type: 'other', sensitivity: 'ordinary', source: 'imported' })));
    if (error) { setNotice('Import failed. Your original local captures are still safe: ' + error.message); return; }
    window.localStorage.removeItem('amstreem.captures.v1');
    setLocalNotes([]);
    const { data } = await supabase.from('memories').select('*').order('updated_at', { ascending: false });
    if (data) setNotes((data as MemoryRow[]).map(row => ({ id: row.id, text: row.content, createdAt: new Date(row.created_at).getTime(), reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).getTime() : null, memoryType: row.memory_type, source: row.source })));
    setNotice('Your selected local captures are now in your account.');
  };

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.';
  }, []);

  const capture = async () => {
    const value = draft.trim();
    if (!value || !supabase) return;
    const { data, error } = await supabase.from('memories').insert({ user_id: user.id, content: value, memory_type: captureType, sensitivity: 'ordinary', source: 'user_created' }).select('*').single();
    if (error) { setNotice('Could not save your memory: ' + error.message); return; }
    const row = data as MemoryRow;
    setNotes(current => [{ id: row.id, text: row.content, createdAt: new Date(row.created_at).getTime(), reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).getTime() : null, memoryType: row.memory_type, source: row.source }, ...current]);
    setDraft(''); setCaptureType('other'); setCaptureOpen(false); setSection('My world');
    setNotice('Saved securely to your Amstreem account.');
    window.setTimeout(() => setNotice(''), 3200);
  };

  const applyQuickTheme = (themeId: string) => {
    document.documentElement.setAttribute('data-theme', themeId);
    window.dispatchEvent(new CustomEvent('amstreem:theme-change', { detail: themeId }));
    try { localStorage.setItem('amstreem.appearance.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('amstreem.appearance.v1') || '{}'), theme: themeId })); } catch { /* device preference remains in memory */ }
    if (supabase) void supabase.schema('public').from('user_settings').upsert({ user_id: user.id, theme: themeId, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).then(({ error }) => { if (error) setNotice('Theme applied. Account sync will retry from Appearance settings.'); });
  };

  const runOmni = () => {
    const query = commandQuery.trim();
    if (!query) return;
    const themeMatch = query.match(/^(?:theme|switch theme|use theme)\s*:?\s*(.+)$/i);
    if (themeMatch) { const theme = quickThemes.find(item => item.label.toLowerCase() === themeMatch[1].trim().toLowerCase() || item.id === themeMatch[1].trim().toLowerCase()); if (theme) { document.documentElement.setAttribute('data-theme',theme.id); window.dispatchEvent(new CustomEvent('amstreem:theme-change',{detail:theme.id})); localStorage.setItem('amstreem.appearance.v1',JSON.stringify({...JSON.parse(localStorage.getItem('amstreem.appearance.v1')||'{}'),theme:theme.id})); setNotice(theme.label+' theme applied instantly.'); setCommandOpen(false); return; } }
    if (commandMode === 'Ask') { setIntelligencePrompt(query); setSection('Intelligence'); setCommandOpen(false); return; }
    if (commandMode === 'Do') {
      const q = query.toLowerCase();
      if (q.includes('habit')) { setSection('Habits'); setCommandOpen(false); return; }
      if (q.includes('memory') || q.includes('note') || q.includes('capture')) { setSection('My world'); setCommandOpen(false); setCaptureOpen(true); return; }
      if (q.includes('task') || q.includes('goal') || q.includes('project')) { setSection('Projects'); setCommandOpen(false); return; }
      if (/^(delete|remove|move|reschedule|complete|archive)\b/.test(q)) { setNotice('No data was changed. This action needs a reviewed proposal in Actions.'); setSection('Actions'); setCommandOpen(false); return; }
      setNotice('Choose a clear action such as new task, new habit or capture a memory.');
      return;
    }
    const scopedNavigation = commandScope ? visibleNavigation.filter(item => item.label === commandScope) : visibleNavigation;
    const match = scopedNavigation.find(item => item.label.toLowerCase() === query.toLowerCase()) || scopedNavigation.find(item => item.label.toLowerCase().includes(query.toLowerCase()));
    if (match) { setSection(match.label); setCommandOpen(false); }
  };

  const changeSection = (next: Section) => {
    const update = () => { setSection(next); setMenuOpen(false); };
    const viewDocument = document as Document & { startViewTransition?: (callback: () => void) => unknown };
    if (viewDocument.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) viewDocument.startViewTransition(update);
    else update();
  };

  const pageCopy: Record<Section, { eyebrow: string; title: string; description: string }> = {
    Today: { eyebrow: 'YOUR PERSONAL ENVIRONMENT', title: 'A life, in motion.', description: 'A place to find clarity, keep what matters close, and move forward in your own way.' },
    Intelligence: { eyebrow: 'THINKING SPACE', title: 'Bring the unfinished thought.', description: 'A place for questions, decisions, possibilities and the things you are still working out.' },
    'My world': { eyebrow: 'YOUR PERSONAL CONTEXT', title: 'The things that make up your world.', description: 'Thoughts and details you choose to keep in view. Nothing is assumed; it starts with you.' },
    Projects: { eyebrow: 'YOUR DIRECTION, MADE PRACTICAL', title: 'Make room for what matters.', description: 'Connect your bigger goals to projects and the next steps that move them forward.' },
    Plan: { eyebrow: 'A WEEK THAT WORKS WITH YOU', title: 'Give your priorities a place.', description: 'A flexible weekly view of the tasks you have chosen to schedule.' },
    Habits: { eyebrow: 'SMALL ACTIONS, OVER TIME', title: 'Make space for consistency.', description: 'Track the things you choose to practise, without turning your life into a streak or a score.' },
    Insights: { eyebrow: 'A CLEARER VIEW OF YOUR PATTERNS', title: 'See what is taking shape.', description: 'Useful observations drawn from the things you choose to track.' },
    Activity: { eyebrow: 'YOUR AMSTREEM JOURNEY', title: 'A record, not a scorecard.', description: 'A calm view of what you have chosen to capture here.' },
    Actions: { eyebrow: 'CONTROLLED INITIATIVE', title: 'Let useful things happen.', description: 'Choose what Amstreem may do, review actions before they happen, and see a clear record afterwards.' },
    Settings: { eyebrow: 'YOUR SPACE, YOUR RULES', title: 'Choose how your space works.', description: 'Review your privacy, understand your data, and keep control of what you have saved.' },
  };

  return (
    <div className="app-shell">
      <aside className={menuOpen ? 'rail rail-open' : 'rail'} data-sheet={sheetSnap}>
        <button className="wordmark" onClick={() => changeSection('Today')} aria-label="Amstreem home">
          <span className="wordmark-symbol">a<span>.</span></span>
          <span className="wordmark-name">amstreem</span>
        </button>
        <div className="mobile-sheet-snaps"><span>YOUR SPACE</span><div><button onClick={()=>setSheetSnap("peek")}>18%</button><button onClick={()=>setSheetSnap("half")}>50%</button><button onClick={()=>setSheetSnap("full")}>92%</button></div></div>\n        <div className="workspace-identity">
          <span className="workspace-sync-dot" />
          <span>PRIVATE WORKSPACE</span>
          <span className="workspace-theme-chip">THEME ACTIVE</span>
        </div>
        {[
          { title: 'COMMAND', items: ['Today', 'Intelligence', 'Actions'] as Section[] },
          { title: 'SPATIAL OS', items: ['My world', 'Projects', 'Plan', 'Habits'] as Section[] },
          { title: 'TELEMETRY', items: ['Insights', 'Activity', 'Settings'] as Section[] },
        ].map(group => {
          const groupItems = visibleNavigation.filter(item => group.items.includes(item.label));
          if (!groupItems.length) return null;
          return <section className="rail-group" key={group.title}>
            <div className="rail-caption">{group.title}</div>
            <nav className="rail-nav" aria-label={group.title + ' navigation'}>
              {groupItems.map(({ label, icon: Icon }) => {
                const shortcut = navigation.findIndex(item => item.label === label);
                return <button key={label} title={label} aria-label={label}
                  aria-keyshortcuts={shortcut < 9 ? 'Meta+' + (shortcut + 1) : undefined}
                  className={section === label ? 'rail-link selected' : 'rail-link'}
                  onClick={() => changeSection(label)}>
                  <Icon size={17} strokeWidth={1.7} />
                  <span>{label === 'My world' ? 'My World / Lattice' : label}</span>
                  {label === 'My world' && notes.length > 0 && <span className="nav-count">{notes.length}</span>}
                  {shortcut < 9 && <kbd className="rail-shortcut">⌘{shortcut + 1}</kbd>}
                </button>;
              })}
            </nav>
          </section>;
        })}
        <div className="rail-bottom">
          <div className="rail-note">
            <div className="rail-note-icon"><Sparkles size={15} /></div>
            <p>Built around your life.<br /><strong>Not the other way around.</strong></p>
          </div>
          <div className="rail-orb-row"><Orb onClick={() => setSection("Actions")} state="idle"/><span>AMSTREEM SYSTEM</span></div>
          <div className="profile-row">
            <div className="profile-avatar">{(user.email || 'A').slice(0,1).toUpperCase()}</div>
            <div><strong>{user.email || 'Your space'}</strong><span>Private account</span></div>
            <button className="auth-signout" onClick={() => { void supabase?.auth.signOut(); }}>Sign out</button>
          </div>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <nav className="mobile-dock" aria-label="Quick navigation">
        {visibleNavigation.filter(item => ['Today','Projects','Intelligence','Plan'].includes(item.label)).map(({label,icon:Icon})=><button key={label} className={section===label?"active":""} onClick={()=>changeSection(label)}><Icon size={18}/><span>{label}</span></button>)}
        <button onClick={()=>setMenuOpen(true)}><Menu size={18}/><span>More</span></button>
      </nav>

      <main className="main-stage">
        <header className="topline">
          <div className="topline-left">
            <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={19} /></button>
            <span>AMSTREEM</span><span className="crumb-slash">/</span><span className="crumb-current">{section}</span>
          </div>
          <div className="topline-right">
            <div className="environment-status"><i /> LIVE SYNC</div>
            <button className="command-trigger" onClick={() => { setCommandQuery(''); setCommandScope(section); setContextOpen(true); setCommandOpen(true); }} aria-label="Open command menu"><Search size={14}/><span>Search or jump to…</span><kbd>⌘ K</kbd></button>
            <button className="context-toggle" onClick={()=>setContextOpen(v=>!v)} aria-expanded={contextOpen} aria-label="Toggle context panel"><Layers3 size={15}/></button>
            <div className="top-avatar">A</div>
          </div>
        </header>

        <div className="canvas">
          <section className="intro-block">
            <div className="intro-copy">
              <div className="kicker"><span className="kicker-line" />{pageCopy[section].eyebrow}</div>
              <h1>{section === 'Today' ? <>{greeting}<br /><em>A life, in motion.</em></> : pageCopy[section].title}</h1>
              <p>{pageCopy[section].description}</p>
            </div>
            <div className="date-stamp">
              <span>{new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date())}</span>
              <strong>{new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'long' }).format(new Date())}</strong>
            </div>
          </section>

<Suspense fallback={<div className="module-loading">Preparing this part of your space…</div>}>
          {section === 'Today' && (
            <>
              <section className="hero-composition">
                <div className="hero-orbit" aria-hidden="true">
                  <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
                  <div className="orbit-core"><span>a<span>.</span></span></div>
                  <i className="orbit-point point-one" /><i className="orbit-point point-two" /><i className="orbit-point point-three" />
                </div>
                <div className="hero-message">
                  <div className="kicker">START WHERE YOU ARE</div>
                  <h2>What's taking up<br /><em>space in your mind?</em></h2>
                  <p>A thought. A possibility. Something you want to change. You don't need to have it figured out before you begin.</p>
                  <button className="begin-button" onClick={() => setSection('Intelligence')}>Enter your thinking space <ArrowUpRight size={16} /></button>
                </div>
                <div className="hero-index"><span>01</span><i /> A SPACE THAT EVOLVES WITH YOU</div>
              </section>

              <TodayBrief userId={user.id} onOpenPlans={() => setSection("Projects")} onOpenInsights={() => setSection("Insights")} onQuickCapture={(value) => { setDraft(value || ""); setCaptureType("other"); setCaptureOpen(true); }} />
              <ContextOverview onOpen={() => setSection("Intelligence")} />

              <section className="start-strip">
                <div className="strip-heading"><span className="kicker">MAKE IT YOURS</span><span className="strip-hint">A few ways to begin</span></div>
                <div className="start-grid">
                  <button className="start-card" onClick={() => setSection('Intelligence')}>
                    <span className="start-number">01</span><span className="start-icon icon-amber"><Atom size={18} /></span>
                    <strong>Think something through</strong><span>Bring a question or a decision.</span><ArrowUpRight className="start-arrow" size={16} />
                  </button>
                  <button className="start-card" onClick={() => { setDraft(''); setCaptureType('other'); setCaptureOpen(true); }}>
                    <span className="start-number">02</span><span className="start-icon icon-sage"><Bookmark size={18} /></span>
                    <strong>Keep a thought</strong><span>Save something you don't want to lose.</span><ArrowUpRight className="start-arrow" size={16} />
                  </button>
                  <button className="start-card" onClick={() => setSection('Projects')}>
                    <span className="start-number">03</span><span className="start-icon icon-blue"><Layers3 size={18} /></span>
                    <strong>Make an idea real</strong><span>Give something meaningful a place.</span><ArrowUpRight className="start-arrow" size={16} />
                  </button>
                </div>
              </section>

              <section className="closing-line">
                <div className="closing-mark">“</div>
                <p>Your life isn't a dashboard to optimise.<br /><em>It's a story you're still shaping.</em></p>
                <span>THE AMSTREEM PRINCIPLE</span>
              </section>
            </>
          )}

          {section === 'Intelligence' && (
            <>
              <IntelligenceChat initialPrompt={intelligencePrompt} />
              <IntelligenceActionBridge userId={user.id} />
              <IntelligenceScreen userId={user.id} onSaved={refreshNotes} />
            </>
          )}

          {section === 'My world' && (
            <section className="collection-area">
              <div className="collection-header"><div><span className="kicker">YOUR CHOSEN CONTEXT</span><h2>{notes.length ? 'Things you chose to keep.' : 'An open space, ready when you are.'}</h2></div><div className="memory-actions">{localNotes.length > 0 && <button className="outline-button" onClick={importLocal}><Download size={15} /> Import {localNotes.length} local captures</button>}{notes.length > 0 && <button className="outline-button" onClick={exportNotes}><Download size={15} /> Export</button>}<button className="outline-button" onClick={() => { setDraft(''); setCaptureOpen(true); }}><Plus size={16} /> Capture a thought</button></div></div>
              {notes.length > 0 && <><div className="memory-search"><Search size={16} /><input aria-label="Search memories" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search your memories…" /><span>{visibleNotes.length} / {notes.length}</span></div><div className="memory-filters"><button className={memoryFilter === 'all' ? 'active' : ''} onClick={() => setMemoryFilter('all')}>All</button>{memoryTypes.map(type => <button key={type.value} className={memoryFilter === type.value ? 'active' : ''} onClick={() => setMemoryFilter(type.value)}>{type.label}</button>)}</div></>}
              {notes.length ? visibleNotes.length ? <div className="thought-list">{visibleNotes.map(note => <article className="thought-item" key={note.id} data-lens-target={note.id} data-lens-kind="memory"><div className="thought-glyph"><Feather size={17} /></div><div className="thought-body"><div className="thought-meta"><span className="memory-type-tag">{memoryTypes.find(type => type.value === note.memoryType)?.label || 'Other'}</span><span>{note.source === 'user_confirmed' ? 'SHARED WITH AMSTREEM' : note.source === 'imported' ? 'IMPORTED BY YOU' : 'CAPTURED BY YOU'}</span></div><p>{note.text}</p><span>UPDATED · {timeLabel(note.createdAt)}</span><div className="memory-review-row">{note.reviewedAt ? <span className="memory-reviewed-label"><CheckCircle2 size={12} /> CONFIRMED · {timeLabel(note.reviewedAt)}</span> : <span className="memory-unreviewed-label">NOT YET REVIEWED</span>}<button className="memory-confirm-button" onClick={() => void confirmMemory(note.id)}><CheckCircle2 size={13} /> Still accurate</button></div></div><MemoryHistory memoryId={note.id} /><button className="delete-capture" onClick={() => startEditing(note)} aria-label="Edit capture"><Pencil size={15} /></button><button className="delete-capture" onClick={() => removeNote(note.id)} aria-label="Delete capture"><Trash2 size={15} /></button></article>)}</div> : <div className="empty-world compact-empty"><h3>No matching captures.</h3><p>Try another word or clear your search.</p><button className="outline-button" onClick={() => setSearchQuery('')}>Clear search</button></div> : <div className="empty-world"><div className="empty-glyph"><Layers3 size={23} /></div><h3>Your world begins with what matters to you.</h3><p>Save a thought, an idea, a question or a detail you want to keep in view.</p><button className="begin-button" onClick={() => { setDraft(''); setCaptureOpen(true); }}>Capture your first thought <ArrowRight size={15} /></button></div>}
              <ContextConnections userId={user.id} />
              <p className="local-note">Your memories are stored in your Amstreem account. Only you can access your rows. Local captures are kept separate until you explicitly import them.</p>
            </section>
          )}

          {section === 'Projects' && <LifeWorkspace userId={user.id} />}
          {section === 'Plan' && <PlanningWorkspace userId={user.id} onOpenPlans={() => setSection('Projects')} />}
          {section === 'Habits' && <HabitTracker userId={user.id} />}
          {section === 'Insights' && <><InsightsDashboard userId={user.id} onOpenProjects={() => setSection('Projects')} onOpenPlan={() => setSection('Plan')} onOpenHabits={() => setSection('Habits')} onOpenIntelligence={(prompt) => { setIntelligencePrompt(prompt); setSection('Intelligence'); }} /></>}

          {section === 'Actions' && <ActionCenter userId={user.id} />}
          {section === 'Settings' && <PrivacySettings userId={user.id} email={user.email} />}

          {section === 'Activity' && (
            <section className="collection-area">
              <PersonalTimeline userId={user.id} />
              <div className="collection-header"><div><span className="kicker">A QUIET RECORD</span><h2>Your recent captures.</h2></div><span className="activity-count">{notes.length} {notes.length === 1 ? 'entry' : 'entries'}</span></div>
              {notes.length ? <div className="thought-list">{notes.map(note => <article className="thought-item" key={note.id}><div className="thought-glyph"><Activity size={17} /></div><div className="thought-body"><p>{note.text}</p><span>{timeLabel(note.createdAt)}</span></div><button className="delete-capture" onClick={() => removeNote(note.id)} aria-label="Delete capture"><Trash2 size={15} /></button></article>)}</div> : <div className="empty-world"><div className="empty-glyph"><Activity size={23} /></div><h3>Nothing to catch up on.</h3><p>This space will reflect the things you choose to do here. No streaks, scores or pressure.</p></div>}
            </section>
          )}

</Suspense>

          <footer className="page-footer"><span>AMSTREEM <i>✳</i> A MORE HUMAN WAY TO MOVE FORWARD</span><span>BUILT TO GROW WITH YOU <i>·</i> 1.0</span></footer>
        </div>
      </main>
      <aside className={contextOpen?"context-panel context-panel-open":"context-panel"} aria-hidden={!contextOpen}>
        <div className="context-panel-head"><div><span className="kicker">CONTEXT LENS</span><h2>Your current space</h2></div><button onClick={()=>setContextOpen(false)} aria-label="Close context panel"><X size={17}/></button></div>
        <p className="context-panel-copy">A quick view of the context you have chosen to keep.</p>
         {commandOpen&&<div className="context-panel-preview" aria-live="polite"><span>OMNI · LIVE PREVIEW</span><p>{commandMode==='Go'?'Navigate to the closest matching part of your space.':commandMode==='Ask'?'Start an Intelligence thread with the current workspace context.':/^(delete|remove|move|reschedule|complete|archive)\b/i.test(commandQuery)?'This is a destructive action. It must be reviewed in Actions; nothing changes before approval.':'Prepare a workspace action. Nothing is saved until you confirm a destination.'}</p></div>}
        <div className="context-panel-stat"><strong>{notes.length}</strong><span>SAVED MEMORIES</span></div>
        {notes.slice(0,5).map(note=><article className="context-panel-memory" key={note.id}><span>{note.memoryType.toUpperCase()}</span><p>{note.text}</p></article>)}
        {!notes.length&&<p className="context-panel-copy">Your context panel will fill as you save thoughts and details in My world.</p>}
        <button className="context-panel-action" onClick={()=>{setSection("My world");setContextOpen(false);}}>Open My world <ArrowUpRight size={13}/></button>
      </aside>
      <aside className={lens.selected ? "spatial-inspector is-docked is-active" : contextOpen ? "spatial-inspector is-docked" : "spatial-inspector"}
        aria-label="Spatial context inspector" aria-hidden={!lens.selected && !contextOpen}>
        <div className="spatial-inspector-head">
          <div><span className="kicker">CONTEXT LENS · LIVE</span><h2>{lensSelection?.title || "Workspace context"}</h2></div>
          <button type="button" onClick={() => { lens.clearTarget(); setContextOpen(false); }} aria-label="Close context inspector"><X size={16}/></button>
        </div>
        {lensSelection ? <>
          <div className="inspector-selected-kind">{lensSelection.kind.toUpperCase()} <span>SELECTED</span></div>
          <p className="inspector-selected-id">{lensSelection.id}</p>
          <div className="inspector-section"><span className="kicker">LINKED CONTEXT</span>
            {lensRelations.memories.map(note=><article className="inspector-memory" key={note.id}><span>{note.memoryType.toUpperCase()} · LINKED</span><p>{note.text}</p></article>)}
            {lensRelations.items.map(item=><article className="inspector-memory" key={item.id}><span>{item.kind.toUpperCase()} · LINKED</span><p>{item.title}</p></article>)}
            {!lensRelations.memories.length && !lensRelations.items.length && <p className="context-panel-copy">No saved memory or life-item links are recorded for this selection yet.</p>}
          </div>
          <div className="inspector-section"><span className="kicker">SPATIAL RELATIONSHIPS</span><p>Parent and child relationships are highlighted in the workspace when their links are present. No relationship is invented for an unlinked item.</p></div>
          <div className="inspector-section"><span className="kicker">AI OBSERVATIONS & CLAIMS</span>
            {lensRelations.claims.map(claim=><article className="inspector-claim" key={claim.id}><span className={'claim-state claim-' + claim.state}>{claim.state.toUpperCase()}</span><p>{claim.text}</p>{claim.confidence !== null && <small>{Math.round(claim.confidence*100)}% recorded confidence</small>}</article>)}
            {!lensRelations.claims.length && <p className="context-panel-copy">No AI claim is attached to this item. Amstreem will not invent an observation to fill the space.</p>}
          </div>
        </> : <>
          <p className="context-panel-copy">Hold Alt over a workspace item or choose “Inspect in Context Lens” to trace its visible relationships.</p>
          <div className="context-panel-stat"><strong>{notes.length}</strong><span>SAVED MEMORIES</span></div>
          {notes.slice(0,4).map(note=><article className="inspector-memory" key={note.id}><span>{note.memoryType.toUpperCase()}</span><p>{note.text}</p></article>)}
        </>}
        <button className="context-panel-action" onClick={()=>{setSection("My world");setContextOpen(false);}}>Open My World <ArrowUpRight size={13}/></button>
      </aside>

      {editingId !== null && <div className="modal-layer" onMouseDown={e => { if (e.target === e.currentTarget) setEditingId(null); }}><section className="capture-modal"><button className="modal-x" onClick={() => setEditingId(null)} aria-label="Close"><X size={18} /></button><div className="modal-symbol"><Pencil size={18} /></div><span className="kicker">EDIT YOUR CAPTURE</span><h2>Keep it <em>accurate.</em></h2><textarea autoFocus rows={5} value={editDraft} onChange={e => setEditDraft(e.target.value)} /><label className="memory-type-select-label">MEMORY CATEGORY<select value={editType} onChange={e => setEditType(e.target.value as MemoryType)}>{memoryTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label><div className="modal-bottom"><span>Changes sync to your Amstreem account.</span><button onClick={saveEdit} disabled={!editDraft.trim()}>Save changes <Check size={15} /></button></div></section></div>}
      {captureOpen && <div className="modal-layer" onMouseDown={e => { if (e.target === e.currentTarget) setCaptureOpen(false); }}>
        <section className="capture-modal">
          <button className="modal-x" onClick={() => setCaptureOpen(false)} aria-label="Close"><X size={18} /></button>
          <div className="modal-symbol"><Feather size={19} /></div>
          <span className="kicker">PERSONAL CAPTURE</span>
          <h2>What do you want<br /><em>to keep close?</em></h2>
          <textarea autoFocus rows={5} value={draft} onChange={e => setDraft(e.target.value)} placeholder="A thought, an idea, something worth remembering…" />
          <label className="memory-type-select-label">WHAT KIND OF MEMORY IS THIS?<select value={captureType} onChange={e => setCaptureType(e.target.value as MemoryType)}>{memoryTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
          <div className="modal-bottom"><span>Nothing is saved until you choose.</span><button onClick={capture} disabled={!draft.trim()}>Add to my world <ArrowUpRight size={15} /></button></div>
        </section>
      </div>}
      {commandOpen && <div className="command-layer" onMouseDown={event => { if (event.target === event.currentTarget) setCommandOpen(false); }}>
        <section className="command-panel" role="dialog" aria-modal="true" aria-label="Omni command menu">
          <div className="omni-modes">{(['Go','Do','Ask'] as const).map(mode=><button key={mode} className={commandMode===mode?'active':''} onClick={()=>setCommandMode(mode)}>{mode}</button>)}<span className="omni-scope-chip">{commandScope ? `SCOPED TO · ${commandScope.toUpperCase()}` : 'ALL MODULES'}{commandScope&&<button type="button" aria-label="Clear command scope" onClick={()=>setCommandScope(null)}>Clear</button>}</span></div>
          <div className="command-search"><Search size={17}/><input autoFocus value={commandQuery} onChange={event=>{const value=event.target.value;setCommandQuery(value);if(/^(ask|why|help|think)\b/i.test(value))setCommandMode('Ask');else if(/^(new|create|move|delete|remove|complete|reschedule)\b/i.test(value))setCommandMode('Do');}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();runOmni();}}} placeholder={commandMode==='Go'?'Go to a module or saved item…':commandMode==='Do'?'Try “new task” or “new habit”…':'Ask Amstreem anything…'} /><kbd>ESC</kbd></div>
          <div className="omni-preview"><span className="kicker">LIVE PREVIEW</span><p>{commandMode==='Go'?'Jump to the closest matching part of your space.':commandMode==='Ask'?'Open an Intelligence thread with this question and your current workspace context.':/^(delete|remove|move|reschedule|complete|archive)\b/i.test(commandQuery)?'This changes existing data. It must become a proposal for review; nothing is changed from Omni.':'Prepare a workspace action. Nothing is saved until you choose a destination.'}</p></div>
          <div className="command-section-label">{commandMode==='Go'?'GO TO':commandMode==='Do'?'SUGGESTED ACTIONS':'ASK INTELLIGENCE'}</div>
          <div className="command-results">{commandMode==='Go' && <div className="command-theme-switcher"><span>QUICK THEMES</span>{quickThemes.filter(theme=>!commandQuery.trim()||theme.label.toLowerCase().includes(commandQuery.trim().toLowerCase())||('theme '+theme.label).toLowerCase().includes(commandQuery.trim().toLowerCase())).map(theme=><button key={theme.id} className="command-theme-chip" onClick={()=>{applyQuickTheme(theme.id);setNotice(theme.label+' theme applied instantly.');setCommandOpen(false);}}><i className={'theme-dot theme-dot-'+theme.id}/>{theme.label}</button>)}</div>}{commandMode==='Go'?navigation.filter(item=>(!commandScope||item.label===commandScope)&&item.label.toLowerCase().includes(commandQuery.trim().toLowerCase())).map(({label,icon:Icon})=><button key={label} onClick={()=>{changeSection(label);setCommandOpen(false);}}><Icon size={16}/><span>{label}</span><ArrowUpRight size={13}/></button>):<button onClick={runOmni} disabled={!commandQuery.trim()}><Sparkles size={16}/><span>{commandMode==='Ask'?'Start an Intelligence thread': 'Continue with this action'}</span><ArrowUpRight size={13}/></button>}</div>
          <div className="command-foot"><span>Go · Do · Ask</span><span><kbd>ENTER</kbd> to continue</span></div>
        </section>
      </div>}
      {notice && <div className="toast"><Check size={15} />{notice}</div>}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [onboardingRequired, setOnboardingRequired] = useState<boolean | null>(null);
  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let active = true;
    const client=supabase;
    if (!session || !client) { setOnboardingRequired(null); return; }
    const checkOnboarding = async () => {
      const db=client.schema('public');
      const {data:goals,error}=await db.from('entities').select('id,body')
        .eq('user_id',session.user.id).eq('kind','goal');
      if(!active)return;
      if(error){
        console.error('Could not check onboarding status:',error.message);
        setOnboardingRequired(false);
        return;
      }
      const hasBirth=(goals||[]).some(goal=>goal.body?.created_from==='constellation_birth');
      if(hasBirth){
        const {data:settings,error:settingsError}=await db.from('user_settings')
          .select('user_id').eq('user_id',session.user.id).maybeSingle();
        if(!active)return;
        if(settingsError){
          console.error('Could not verify onboarding settings:',settingsError.message);
          setOnboardingRequired(true);
        }else setOnboardingRequired(!settings);
      }else{
        // Preserve existing accounts: a pre-existing goal means onboarding is not forced.
        setOnboardingRequired(!(goals&&goals.length>0));
      }
    };
    void checkOnboarding();
    return () => { active = false; };
  }, [session?.user.id]);

  if (!isSupabaseConfigured || !supabase) return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><span className="wordmark-symbol">a<span>.</span></span><span className="wordmark-name">amstreem</span></div><h1>Connection <em>needed.</em></h1><p className="auth-copy">The secure account connection is not configured yet. Add the Supabase URL and publishable key to the Render environment to continue.</p></section></main>;
  if (!ready) return <main className="auth-screen"><section className="auth-card"><div className="auth-orb"><Sparkles size={25}/></div><p className="auth-copy">Preparing your private space…</p></section></main>;
  if (!session) return <AuthScreen client={supabase} />;
  if (onboardingRequired === null) {
    return <main className="auth-screen"><section className="auth-card"><div className="auth-orb"><Sparkles size={25}/></div><p className="auth-copy">Preparing your constellation…</p></section></main>;
  }
  if (onboardingRequired) return <Suspense fallback={<main className="auth-screen"><p className="auth-copy">Preparing your space…</p></main>}><Onboarding userId={session.user.id} onComplete={() => setOnboardingRequired(false)} /></Suspense>;
  return <ContextLensProvider><Workspace user={session.user} /></ContextLensProvider>;
}
