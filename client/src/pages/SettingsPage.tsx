import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Upload } from 'lucide-react';
import { primeAtlasAudio } from '../lib/microFeedback';
import { api, json } from '../lib/api';
import { Button, Card, Field, PageHeader, TextInput } from '../components/ui';

type Settings = Record<string, string>;
const themeBackgrounds: Record<string, string> = {
  'onyx-contrast': '#0C0C0B',
  'warm-alabaster': '#F8F7F2',
  'spacex-telemetry': '#05070A',
  'nocturne-violet': '#0E0B1D',
  'crimson-velvet': '#14060A',
  'midnight-bloom': '#0A0A1F',
  'afterglow-amber': '#1A082E',
  'rose-gold': '#FFF4EC',
  'steel-sky': '#F1F5F9'
};
function applyTheme(themeId: string) {
  if (!themeBackgrounds[themeId]) return;
  localStorage.setItem('atlas_theme', themeId);
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  root.style.colorScheme = ['warm-alabaster','rose-gold','steel-sky'].includes(themeId) ? 'light' : 'dark';
  root.style.backgroundColor = themeBackgrounds[themeId];
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', themeBackgrounds[themeId]);
}
const lifeAreaOptions = [
  { id: 'health', name: 'Health & Fitness', desc: 'Training, nutrition and wellbeing', icon: '◈' },
  { id: 'education', name: 'Education & Learning', desc: 'Studying, reading and new skills', icon: '⌁' },
  { id: 'career', name: 'Career & Business', desc: 'Work, business and professional growth', icon: '↗' },
  { id: 'finance', name: 'Financial Growth', desc: 'Budgeting, saving and financial goals', icon: '◇' },
  { id: 'faith', name: 'Faith & Spirituality', desc: 'Faith, worship and spiritual development', icon: '✧' },
  { id: 'personal', name: 'Personal Development', desc: 'Discipline, mindset and self-improvement', icon: '◎' },
  { id: 'relationships', name: 'Relationships', desc: 'Family, friends and social connections', icon: '♡' },
  { id: 'lifestyle', name: 'Lifestyle & Organisation', desc: 'Routines, time and daily life', icon: '⌂' }
];
const defaultLifeAreas = lifeAreaOptions.map(area => area.id);
const themes = [
  { group: 'Architectural palettes', items: [
    { id: 'onyx-contrast', name: 'Onyx Contrast', note: 'Pure carbon · Vercel monochrome', colors: ['#0C0C0B','#131211','#292826','#FFFFFF'] },
    { id: 'warm-alabaster', name: 'Warm Alabaster', note: 'Gallery paper · Warm bronze', colors: ['#F8F7F2','#FFFFFF','#E1DDD0','#5E5748'] },
    { id: 'spacex-telemetry', name: 'SpaceX Telemetry', note: 'Deep cosmos · Telemetry azure', colors: ['#05070A','#0B0F14','#1E293B','#38BDF8'] },
    { id: 'nocturne-violet', name: 'Nocturne Violet', note: 'Obsidian plum · Royal lavender', colors: ['#0E0B1D','#17122D','#3A3A52','#8B7CC7'] },
    { id: 'crimson-velvet', name: 'Crimson Velvet', note: 'Deep burgundy · Velvet rose', colors: ['#14060A','#240A12','#4A3A40','#D98A9B'] },
    { id: 'midnight-bloom', name: 'Midnight Bloom', note: 'Midnight indigo · Bloom pink', colors: ['#0A0A1F','#161233','#3D2473','#D35199'] },
    { id: 'afterglow-amber', name: 'Afterglow Amber', note: 'Deep twilight · Sunset amber', colors: ['#1A082E','#24103B','#4C2875','#FFC371'] },
    { id: 'rose-gold', name: 'Rose Gold', note: 'Soft blush · Rose-gold metal', colors: ['#FFF4EC','#FFFFFF','#E8C2B3','#8A595B'] },
    { id: 'steel-sky', name: 'Steel Sky', note: 'Cool slate · Quiet architectural blue', colors: ['#F1F5F9','#FFFFFF','#E2E8F0','#475569'] }
  ]}
];
export function SettingsPage() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
  const religionSetting = settings.data?.religion || settings.data?.faith_tradition || 'none';
  const normalizedReligion = religionSetting.toLowerCase();
  const religion = ['general','prefer_not_to_say','other','none','secular'].includes(normalizedReligion) ? 'none' : normalizedReligion;
  const [name, setName] = useState('');
  const [northStar, setNorthStar] = useState('');
  const [target, setTarget] = useState('80');
  const [theme, setTheme] = useState('onyx-contrast');
  const [workspaceMode, setWorkspaceMode] = useState<'life-planner'|'student-os'|'second-brain'>('life-planner');
  const [features, setFeatures] = useState<string[]>(['calendar','focus','rituals','selfcontrol','learning','library','deen']);
  const [selectedLifeAreas, setSelectedLifeAreas] = useState<string[]>(defaultLifeAreas.filter(id => id !== 'faith'));
  const [soundFeedback, setSoundFeedback] = useState(() => { try { return localStorage.getItem('atlas-sound-feedback') === 'on'; } catch { return false; } });
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (settings.data) {
      setName(settings.data.display_name || '');
      setNorthStar(settings.data.north_star || '');
      setTarget(settings.data.daily_target || '80');
      const storedTheme = localStorage.getItem('atlas_theme') || '';
      const savedTheme = themeBackgrounds[storedTheme] ? storedTheme : themeBackgrounds[settings.data.theme] ? settings.data.theme : 'onyx-contrast';
      setTheme(savedTheme);
      applyTheme(savedTheme);
      setWorkspaceMode((settings.data.workspace_mode as 'life-planner'|'student-os'|'second-brain') || 'life-planner');
      try { setFeatures(settings.data.features ? JSON.parse(settings.data.features).map((feature: string) => feature === 'values' ? 'deen' : feature) : ['calendar','focus','rituals','selfcontrol','learning','library','deen']); } catch { setFeatures(['calendar','focus','rituals','selfcontrol','learning','library','deen']); }
      const defaultAreas = religion === 'none' ? defaultLifeAreas.filter(id => id !== 'faith') : defaultLifeAreas;
      try { const saved = settings.data.life_areas ? JSON.parse(settings.data.life_areas) : defaultAreas; setSelectedLifeAreas(Array.isArray(saved) ? saved.filter((id: string) => lifeAreaOptions.some(area => area.id === id)) : defaultAreas); } catch { setSelectedLifeAreas(defaultAreas); }
    }
  }, [settings.data]);
  const save = useMutation({
    mutationFn: () => { applyTheme(theme); return api('/settings', json('PATCH', { display_name: name, north_star: northStar, daily_target: Number(target), theme: theme === 'steel-sky' ? (settings.data?.theme || 'onyx-contrast') : theme, workspace_mode: workspaceMode, features, life_areas: selectedLifeAreas })); },
    onSuccess: () => { setMessage('Your preferences have been saved.'); void client.invalidateQueries({ queryKey: ['settings'] }); }
  });
  async function exportData() {
    try {
      const backup = await api<Record<string, unknown>>('/export');
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = 'amstreem-atlas-backup.json'; link.click();
      URL.revokeObjectURL(url);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Export failed.'); }
  }
  async function importData(file?: File) {
    if (!file) return;
    if (!window.confirm('Importing a backup replaces the workspace records represented in that file. Continue only if this is the backup you intend to restore.')) return;
    try {
      const backup = JSON.parse(await file.text());
      await api('/import', json('POST', backup));
      setMessage('Backup imported successfully.');
      await client.invalidateQueries();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Import failed.'); }
  }
  return <div className="stack">
    <PageHeader eyebrow="PREFERENCES / OWNERSHIP" title="Settings" description="Shape your workspace and keep control of your data." />
    <Card><div className="card-heading"><div><h2>Personal preferences</h2><p>These settings apply to your private workspace.</p></div></div>
      <form className="form-stack" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
        <Field label="Display name"><TextInput value={name} onChange={event => setName(event.target.value)} placeholder="How Atlas should address you" /></Field>
        <Field label="North star"><TextInput value={northStar} onChange={event => setNorthStar(event.target.value)} placeholder="What are you orienting your effort around?" /></Field>
        <Field label="Your life areas"><p className="field__hint">Choose the parts of life you want Atlas to help you improve. Your selection can change whenever your priorities do.</p><div className="settings-module-grid">{lifeAreaOptions.map(area => <label className="settings-module-choice" key={area.id}><input type="checkbox" checked={selectedLifeAreas.includes(area.id)} onChange={event => setSelectedLifeAreas(current => event.target.checked ? [...current, area.id] : current.filter(id => id !== area.id))} /><span><b>{area.id === 'faith' && religion === 'islam' ? 'Deen & Spirituality' : area.name}</b><small>{area.id === 'faith' && religion === 'islam' ? 'Deen, worship and spiritual development' : area.desc}</small></span></label>)}</div><p className="field__hint">{selectedLifeAreas.length} of {lifeAreaOptions.length} areas selected. Select at least one area.</p></Field>
        <Field label="Daily focus intention (minutes)"><TextInput type="number" min="10" max="600" value={target} onChange={event => setTarget(event.target.value)} /></Field>
        <Field label="Optional workspace views"><p className="field__hint">Your six core pillars always stay available. Turn secondary views on or off as your workspace needs change.</p><div className="settings-module-grid">{[{id:'calendar',name:'Calendar',desc:'A calendar view inside Projects & Tasks.'},{id:'library',name:'Personal Library',desc:'A library tab inside Learning Studio.'}].map(module => <label className="settings-module-choice" key={module.id}><input type="checkbox" checked={features.includes(module.id)} onChange={event => setFeatures(current => event.target.checked ? [...current,module.id] : current.filter(id => id !== module.id))} /><span><b>{module.name}</b><small>{module.desc}</small></span></label>)}</div></Field>
        <Field label="Micro-feedback"><label className="settings-module-choice"><input type="checkbox" checked={soundFeedback} onChange={event => { const enabled = event.target.checked; setSoundFeedback(enabled); try { localStorage.setItem('atlas-sound-feedback', enabled ? 'on' : 'off'); } catch { /* Optional audio. */ } if (enabled) primeAtlasAudio(); }} /><span><b>Subtle sound cues</b><small>{religion==='islam'?'Quiet 15ms ticks for task and Salah check-offs':religion==='christianity'?'Quiet 15ms ticks for task and prayer check-offs':'Quiet 15ms ticks for task and habit check-offs'}, plus a soft Focus completion chime. Off by default.</small></span></label></Field>
        <Field label="Workspace mode"><p className="field__hint">Choose the working context. Your tasks, projects and records remain in the same workspace.</p><div className="settings-mode-picker">{[{id:"life-planner",label:"Life Planner"},{id:"student-os",label:"Student OS"},{id:"second-brain",label:"Second Brain"}].map(mode => <button type="button" key={mode.id} aria-pressed={workspaceMode===mode.id} className={workspaceMode===mode.id?"is-active":""} onClick={()=>setWorkspaceMode(mode.id as typeof workspaceMode)}>{mode.label}</button>)}</div></Field>
        <Field label="Appearance">
          <div className="theme-picker-groups">
            {themes.map(group => <section className="theme-picker-group" key={group.group}>
              <div className="theme-picker-group__heading">{group.group} palettes <small>{group.items.length} styles</small></div>
              <div className="theme-picker-grid">
                {group.items.map(item => <button key={item.id} type="button" className="theme-preset" aria-pressed={theme === item.id} onClick={() => { setTheme(item.id); applyTheme(item.id); }}>
                  <span className="theme-preset__swatches" aria-hidden="true">{item.colors.map((color, index) => <i key={index} style={{ background: color }} />)}</span>
                  <span className="theme-preset__copy"><b>{item.name}</b><small>{item.note}</small></span>
                  <span className="theme-preset__check">{theme === item.id ? <Check size={14} strokeWidth={2.4}/> : null}</span>
                </button>)}
              </div>
            </section>)}
          </div>
        </Field>
        <div><Button type="submit" disabled={save.isPending || selectedLifeAreas.length === 0}>Save preferences</Button></div>
      </form>
      {message && <p className="form-message" role="status">{message}</p>}
    </Card>
    <Card><div className="card-heading"><div><h2>Your data belongs to you.</h2><p>Download a backup or restore one you already have.</p></div></div><div className="data-actions"><Button variant="secondary" onClick={() => void exportData()}><Download size={16} /> Export backup</Button><label className="button button--secondary file-button"><Upload size={16} /> Import backup<input type="file" accept="application/json,.json" hidden onChange={event => void importData(event.target.files?.[0])} /></label></div><p className="field__hint">Import replaces the workspace records represented in the backup. Only restore a file you trust.</p></Card>
  </div>;
}