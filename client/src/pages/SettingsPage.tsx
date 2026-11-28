import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Upload } from 'lucide-react';
import { primeAtlasAudio } from '../lib/microFeedback';
import { supabase } from '../lib/supabase';
import { api, json } from '../lib/api';
import { applyAtlasContrast, applyAtlasMotionPreference, applyAtlasTheme, normalizeAtlasThemePreference, transitionAtlasTheme, type AtlasMotionPreference } from '../design/theme';
import { Button, Card, Field, PageHeader, TextInput } from '../components/ui';

type Settings = Record<string, string>;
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
const xpModuleOptions = [
  { id: 'actions', name: 'Actions', desc: 'Tasks and focus sessions.' },
  { id: 'goals', name: 'Goals', desc: 'Completed goals and milestones.' },
  { id: 'habits', name: 'Habits', desc: 'Habit check-ins.' },
  { id: 'learning', name: 'Learning', desc: 'Completed learning items.' },
  { id: 'growth', name: 'Growth', desc: 'Submitted reviews.' },
  { id: 'residence', name: 'Residence', desc: 'Weekly challenge completion.' }
];
const defaultXpModules = xpModuleOptions.map(module => module.id);
const defaultStreakModules = ['habits'];
const notificationCategoryOptions = [
  { id: 'tasks', name: 'Actions', desc: 'Task and execution reminders.' },
  { id: 'goals', name: 'Goals', desc: 'Goal momentum suggestions.' },
  { id: 'habits', name: 'Habits', desc: 'Habit streak reminders.' },
  { id: 'learning', name: 'Learning', desc: 'Learning path reminders.' },
  { id: 'growth', name: 'Growth', desc: 'Reflection and review prompts.' },
  { id: 'weekly_review', name: 'Weekly review', desc: 'When your weekly review is ready.' },
  { id: 'system', name: 'Planning', desc: 'Calendar load and system notices.' }
];
const themes = [
  { group: 'Dark', items: [
    { id: 'aurum', name: 'Aurum', note: 'Focused, premium', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'ember', name: 'Ember', note: 'Warm, grounded', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'abyss', name: 'Abyss', note: 'Calm, deep-focus', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'verdant', name: 'Verdant', note: 'Natural, steady', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'rose-dusk', name: 'Rose Dusk', note: 'Soft, reflective', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] }
  ]},
  { group: 'Light', items: [
    { id: 'parchment', name: 'Parchment', note: 'Warm paper, daytime', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'porcelain', name: 'Porcelain', note: 'Clean, cool', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'sage-paper', name: 'Sage Paper', note: 'Quiet, natural', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'blush-linen', name: 'Blush Linen', note: 'Soft, warm', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] },
    { id: 'mist-lavender', name: 'Mist Lavender', note: 'Airy, creative', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] }
  ]},
  { group: 'Automatic', items: [
    { id: 'auto', name: 'Auto', note: 'Aurum at night, Parchment by day', colors: ['var(--am-bg-0)','var(--am-bg-2)','var(--am-accent-500)','var(--am-tx-0)'] }
  ]}
];
export function SettingsPage() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
  const [name, setName] = useState('');
  const [northStar, setNorthStar] = useState('');
  const [target, setTarget] = useState('80');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos');
  const [theme, setTheme] = useState('aurum');
  const [themeRevert, setThemeRevert] = useState('');
  const previewTimer = useRef<number | undefined>(undefined);
  const [communicationStyle, setCommunicationStyle] = useState('adaptive');
  const [features, setFeatures] = useState<string[]>(['calendar','focus','rituals','selfcontrol','learning','library','deen']);
  const [selectedLifeAreas, setSelectedLifeAreas] = useState<string[]>(defaultLifeAreas);
  const [xpEnabledModules, setXpEnabledModules] = useState<string[]>(defaultXpModules);
  const [streaksEnabledModules, setStreaksEnabledModules] = useState<string[]>(defaultStreakModules);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationCategories, setNotificationCategories] = useState<string[]>([]);
  const [autoApproveCategories, setAutoApproveCategories] = useState<string[]>([]);
  const [notificationQuietHours, setNotificationQuietHours] = useState({ start: '22:00', end: '08:00' });
  const [soundFeedback, setSoundFeedback] = useState(() => { try { return localStorage.getItem('atlas-sound-feedback') === 'on'; } catch { return false; } });
  const [highContrast, setHighContrast] = useState(() => { try { return localStorage.getItem('atlas-high-contrast') === 'on'; } catch { return false; } });
  const [motionPreference, setMotionPreference] = useState<AtlasMotionPreference>(() => { try { const value = localStorage.getItem('atlas-motion-preference'); return value === 'reduced' || value === 'full' || value === 'off' ? value : 'system'; } catch { return 'system'; } });
  useEffect(() => { applyAtlasContrast(highContrast); }, [highContrast]);
  useEffect(() => { applyAtlasMotionPreference(motionPreference); }, [motionPreference]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (settings.data) {
      setName(settings.data.display_name || '');
      setNorthStar(settings.data.north_star || '');
      setTarget(settings.data.daily_target || '80');
      setTimezone(settings.data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos');
      setTheme(normalizeAtlasThemePreference(settings.data.theme || 'aurum'));
      setCommunicationStyle(settings.data.communication_style || 'adaptive');
      applyAtlasTheme(settings.data.theme || 'shadowed-alchemist');
      try { setFeatures(settings.data.features ? JSON.parse(settings.data.features).map((feature: string) => feature === 'values' ? 'deen' : feature) : ['calendar','focus','rituals','selfcontrol','learning','library','deen']); } catch { setFeatures(['calendar','focus','rituals','selfcontrol','learning','library','deen']); }
      try { const saved = settings.data.life_areas ? JSON.parse(settings.data.life_areas) : defaultLifeAreas; setSelectedLifeAreas(Array.isArray(saved) ? saved.filter((id: string) => lifeAreaOptions.some(area => area.id === id)) : defaultLifeAreas); } catch { setSelectedLifeAreas(defaultLifeAreas); }
      try { const saved = settings.data.xp_enabled_modules ? JSON.parse(settings.data.xp_enabled_modules) : defaultXpModules; setXpEnabledModules(Array.isArray(saved) ? saved.filter((id: string) => xpModuleOptions.some(module => module.id === id)) : defaultXpModules); } catch { setXpEnabledModules(defaultXpModules); }
      try { const saved = settings.data.streaks_enabled_modules ? JSON.parse(settings.data.streaks_enabled_modules) : defaultStreakModules; setStreaksEnabledModules(Array.isArray(saved) ? saved.filter((id: string) => id === 'habits') : defaultStreakModules); } catch { setStreaksEnabledModules(defaultStreakModules); }
      setNotificationsEnabled(settings.data.notifications_enabled === 'true');
      try { const saved = settings.data.notification_categories ? JSON.parse(settings.data.notification_categories) : []; setNotificationCategories(Array.isArray(saved) ? saved.filter((id: string) => notificationCategoryOptions.some(item => item.id === id)) : []); } catch { setNotificationCategories([]); }
      try { const saved = settings.data.auto_approve_categories ? JSON.parse(settings.data.auto_approve_categories) : []; setAutoApproveCategories(Array.isArray(saved) ? saved.filter((id: string) => ['tasks','schedule_blocks','habits'].includes(id)) : []); } catch { setAutoApproveCategories([]); }
      try { const saved = settings.data.notification_quiet_hours ? JSON.parse(settings.data.notification_quiet_hours) : { start: '22:00', end: '08:00' }; setNotificationQuietHours({ start: saved.start || '22:00', end: saved.end || '08:00' }); } catch { setNotificationQuietHours({ start: '22:00', end: '08:00' }); }
    }
  }, [settings.data]);
  const save = useMutation({
    mutationFn: async () => {
      applyAtlasTheme(theme);
      const saved = await api('/settings', json('PATCH', { display_name: name, north_star: northStar, daily_target: Number(target), timezone, theme, features, life_areas: selectedLifeAreas, communication_style: communicationStyle, xp_enabled_modules: xpEnabledModules, streaks_enabled_modules: streaksEnabledModules, notifications_enabled: notificationsEnabled, notification_categories: notificationCategories, notification_quiet_hours: notificationQuietHours, auto_approve_categories: autoApproveCategories }));
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('Sign in again to save your theme preference.');
      const { error: themeError } = await (supabase as any).from('user_settings').upsert({ user_id: user.id, theme, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (themeError) throw new Error('Workspace settings saved, but the account theme could not be synced: ' + themeError.message);
      return saved;
    },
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
        <Field label="Your life areas"><p className="field__hint">Choose the parts of life you want Atlas to help you improve. Your selection can change whenever your priorities do.</p><div className="settings-module-grid">{lifeAreaOptions.map(area => <label className="settings-module-choice" key={area.id}><input type="checkbox" checked={selectedLifeAreas.includes(area.id)} onChange={event => setSelectedLifeAreas(current => event.target.checked ? [...current, area.id] : current.filter(id => id !== area.id))} /><span><b>{area.name}</b><small>{area.desc}</small></span></label>)}</div><p className="field__hint">{selectedLifeAreas.length} of {lifeAreaOptions.length} areas selected. Select at least one area.</p></Field>
        <Field label="How Atlas communicates">
          <p className="field__hint">Atlas can combine three roles and shift emphasis with the situation. Your preference guides its tone; it does not grant permission to take actions.</p>
          <div className="settings-module-grid">
            {[
              { id: 'adaptive', name: 'Adaptive combination', desc: 'A composed, capable assistant; approachable when you need support; analytical and candid when decisions need scrutiny.' },
              { id: 'jarvis', name: 'Personal Jarvis', desc: 'Composed, precise, proactive and focused on getting things done.' },
              { id: 'companion', name: 'Personal companion', desc: 'Warm, conversational, patient and supportive.' },
              { id: 'advisor', name: 'Strategic advisor', desc: 'Insightful, evidence-led, direct and willing to challenge assumptions.' }
            ].map(option => <label className="settings-module-choice" key={option.id}>
              <input type="radio" name="communication-style" value={option.id} checked={communicationStyle === option.id} onChange={() => setCommunicationStyle(option.id)} />
              <span><b>{option.name}</b><small>{option.desc}</small></span>
            </label>)}
          </div>
          {communicationStyle === 'adaptive' && <p className="field__hint">Adaptive combination is selected: Atlas should read the context instead of repeating a fixed script.</p>}
        </Field>
        <Field label="Daily focus intention (minutes)"><TextInput type="number" min="10" max="600" value={target} onChange={event => setTarget(event.target.value)} /></Field>
        <Field label="Time zone"><p className="field__hint">Atlas uses this IANA time zone to decide when your day begins and ends.</p><TextInput value={timezone} onChange={event => setTimezone(event.target.value)} placeholder="Africa/Lagos" /></Field>
        <Field label="Progress & XP">
          <p className="field__hint">XP is optional. Turn it off for any module without disabling progress, achievements or your underlying records.</p>
          <div className="settings-module-grid">
            {xpModuleOptions.map(module => <label className="settings-module-choice" key={module.id}>
              <input type="checkbox" checked={xpEnabledModules.includes(module.id)} onChange={event => setXpEnabledModules(current => event.target.checked ? [...current, module.id] : current.filter(id => id !== module.id))} />
              <span><b>{module.name}</b><small>{module.desc}</small></span>
            </label>)}
          </div>
        </Field>
        <Field label="Streaks">
          <p className="field__hint">Streaks are optional too. The current habit streak uses check-in events and allows one recovery day per week.</p>
          <div className="settings-module-grid">
            <label className="settings-module-choice">
              <input type="checkbox" checked={streaksEnabledModules.includes('habits')} onChange={event => setStreaksEnabledModules(event.target.checked ? ['habits'] : [])} />
              <span><b>Habits</b><small>Count habit check-in streaks with one weekly recovery day.</small></span>
            </label>
          </div>
        </Field>
        <Field label="Notifications">
          <label className="settings-module-choice">
            <input type="checkbox" checked={notificationsEnabled} onChange={event => setNotificationsEnabled(event.target.checked)} />
            <span><b>Enable in-app notifications</b><small>Optional. Atlas limits delivery to three per day and respects quiet hours. Email and push are not enabled yet.</small></span>
          </label>
          {notificationsEnabled && <>
            <p className="field__hint">Choose the categories Atlas may notify you about. Nothing is selected automatically.</p>
            <div className="settings-module-grid">
              {notificationCategoryOptions.map(item => <label className="settings-module-choice" key={item.id}>
                <input type="checkbox" checked={notificationCategories.includes(item.id)} onChange={event => setNotificationCategories(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} />
                <span><b>{item.name}</b><small>{item.desc}</small></span>
              </label>)}
            </div>
            <div className="settings-time-range">
              <label>Quiet hours start <input type="time" value={notificationQuietHours.start} onChange={event => setNotificationQuietHours(current => ({ ...current, start: event.target.value }))} /></label>
              <label>Quiet hours end <input type="time" value={notificationQuietHours.end} onChange={event => setNotificationQuietHours(current => ({ ...current, end: event.target.value }))} /></label>
            </div>
          </>}
        </Field>
        <Field label="Airlock · low-risk auto-approval">
          <p className="field__hint">Selected categories may approve Low-risk proposals automatically and notify you. Medium and High risk always require your 600 ms hold.</p>
          <div className="settings-module-grid">
            {[
              {id:'tasks',name:'Tasks',desc:'Small task edits and status changes.'},
              {id:'schedule_blocks',name:'Schedule blocks',desc:'Low-risk calendar adjustments.'},
              {id:'habits',name:'Habits',desc:'Low-risk habit record changes.'}
            ].map(item=><label className="settings-module-choice" key={item.id}>
              <input type="checkbox" checked={autoApproveCategories.includes(item.id)} onChange={event=>setAutoApproveCategories(current=>event.target.checked?[...current,item.id]:current.filter(id=>id!==item.id))}/>
              <span><b>{item.name}</b><small>{item.desc}</small></span>
            </label>)}
          </div>
        </Field>
        <Field label="Optional workspace views"><p className="field__hint">Your six core pillars always stay available. Turn secondary views on or off as your workspace needs change.</p><div className="settings-module-grid">{[{id:'calendar',name:'Calendar',desc:'A calendar view inside Projects & Tasks.'},{id:'library',name:'Personal Library',desc:'A library tab inside Learning Studio.'}].map(module => <label className="settings-module-choice" key={module.id}><input type="checkbox" checked={features.includes(module.id)} onChange={event => setFeatures(current => event.target.checked ? [...current,module.id] : current.filter(id => id !== module.id))} /><span><b>{module.name}</b><small>{module.desc}</small></span></label>)}</div></Field>
        <Field label="Micro-feedback"><label className="settings-module-choice"><input type="checkbox" checked={soundFeedback} onChange={event => { const enabled = event.target.checked; setSoundFeedback(enabled); try { localStorage.setItem('atlas-sound-feedback', enabled ? 'on' : 'off'); } catch { /* Optional audio. */ } if (enabled) primeAtlasAudio(); }} /><span><b>Subtle sound cues</b><small>Quiet 15ms ticks for task and prayer check-offs, plus a soft Focus completion chime. Off by default.</small></span></label></Field>
        <Field label="Accessibility"><label className="settings-module-choice"><input type="checkbox" checked={highContrast} onChange={event => setHighContrast(event.target.checked)} /><span><b>High-contrast interface</b><small>Strengthen borders and secondary text for easier reading on every Atlas screen.</small></span></label></Field>
        <Field label="Motion">
          <label className="settings-module-choice">
            <span><b>Interface motion</b><small>Choose whether Atlas follows your device or reduces animation. This preference stays on this device.</small></span>
            <select className="field-input" aria-label="Interface motion preference" value={motionPreference} onChange={event => setMotionPreference(event.target.value as AtlasMotionPreference)}>
              <option value="system">System</option>
              <option value="reduced">Reduced</option>
              <option value="off">Off</option>
              <option value="full">Full</option>
            </select>
          </label>
        </Field>
        <Field label="Appearance">
          <div className="theme-picker-groups">
            {themes.map(group => <section className="theme-picker-group" key={group.group}>
              <div className="theme-picker-group__heading">{group.group} palettes <small>{group.items.length} styles</small></div>
              <div className="theme-picker-grid">
                {group.items.map(item => <button key={item.id} type="button" className="theme-preset" aria-pressed={theme === item.id} onMouseEnter={() => { window.clearTimeout(previewTimer.current); previewTimer.current = window.setTimeout(() => applyAtlasTheme(item.id), 200); }} onMouseLeave={() => { window.clearTimeout(previewTimer.current); applyAtlasTheme(theme); }} onClick={event => { window.clearTimeout(previewTimer.current); const previous = theme; setTheme(item.id); transitionAtlasTheme(item.id, event.clientX, event.clientY); setThemeRevert(previous); window.setTimeout(() => setThemeRevert(''), 6000); }}>
                  <span className="theme-preset__swatches" aria-hidden="true">{item.colors.map((color, index) => <i key={index} style={{ background: color }} />)}</span>
                  <span className="theme-preset__copy"><b>{item.name}</b><small>{item.note}</small></span>
                  <span className="theme-preset__check">{theme === item.id ? <Check size={14} strokeWidth={2.4}/> : null}</span>
                </button>)}
              </div>
            </section>)}
          </div>
          {themeRevert && <p className="field__hint" role="status">Theme changed. <button type="button" className="text-button" onClick={() => { setTheme(themeRevert); transitionAtlasTheme(themeRevert); setThemeRevert(''); }}>Revert</button></p>}
        </Field>
        <div><Button type="submit" disabled={save.isPending || selectedLifeAreas.length === 0}>Save preferences</Button></div>
      </form>
      {message && <p className="form-message" role="status">{message}</p>}
    </Card>
    <Card><div className="card-heading"><div><h2>Your data belongs to you.</h2><p>Download a backup or restore one you already have.</p></div></div><div className="data-actions"><Button variant="secondary" onClick={() => void exportData()}><Download size={16} /> Export backup</Button><label className="button button--secondary file-button"><Upload size={16} /> Import backup<input type="file" accept="application/json,.json" hidden onChange={event => void importData(event.target.files?.[0])} /></label></div><p className="field__hint">Import replaces the workspace records represented in the backup. Only restore a file you trust.</p></Card>
  </div>;
}