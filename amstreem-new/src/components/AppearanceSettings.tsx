import { useEffect, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import { supabase } from '../lib/supabase';

const themes = ['aurum', 'ember', 'abyss', 'verdant', 'rose-dusk', 'parchment', 'porcelain', 'sage-paper', 'blush-linen', 'mist-lavender', 'auto'] as const;
type Prefs = { theme: string; hue: number; ambient: number; density: 'comfortable' | 'compact'; motion: 'full' | 'reduced' | 'off' };
const defaults: Prefs = { theme: 'aurum', hue: 0, ambient: 35, density: 'comfortable', motion: 'full' };

function read(): Prefs {
  try {
    const value = JSON.parse(localStorage.getItem('amstreem.appearance.v1') || '{}') as Partial<Prefs>;
    return {
      theme: themes.includes(value.theme as typeof themes[number]) ? value.theme! : defaults.theme,
      hue: Number.isFinite(value.hue) ? Math.max(-30, Math.min(30, value.hue!)) : defaults.hue,
      ambient: Number.isFinite(value.ambient) ? Math.max(0, Math.min(100, value.ambient!)) : defaults.ambient,
      density: value.density === 'compact' ? 'compact' : 'comfortable',
      motion: value.motion === 'reduced' || value.motion === 'off' ? value.motion : 'full',
    };
  } catch { return defaults; }
}

function apply(prefs: Prefs) {
  const root = document.documentElement;
  const theme = prefs.theme === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'parchment' : 'aurum')
    : prefs.theme;
  root.dataset.theme = theme;
  root.dataset.density = prefs.density;
  root.dataset.motion = prefs.motion;
  root.style.setProperty('--accent-hue-shift', prefs.hue + 'deg');
  root.style.setProperty('--ambient-intensity', String(prefs.ambient / 100));
}

export default function AppearanceSettings({ userId }: { userId: string }) {
  const [prefs, setPrefs] = useState<Prefs>(read);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    let alive = true;
    if (!supabase) { setLoaded(true); return; }
    void supabase.schema('public').from('user_settings').select('theme').eq('user_id', userId).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (data?.theme && themes.includes(data.theme as typeof themes[number])) {
          setPrefs(current => ({ ...current, theme: data.theme }));
        }
        if (error) setSaveMessage('Could not load the account theme. Browser preferences remain available.');
        setLoaded(true);
      });
    return () => { alive = false; };
  }, [userId]);

  useEffect(() => {
    apply(prefs);
    localStorage.setItem('amstreem.appearance.v1', JSON.stringify(prefs));
    if (!loaded || !supabase) return;
    let alive = true;
    setSaving(true);
    void supabase.schema('public').from('user_settings')
      .upsert({ user_id: userId, theme: prefs.theme, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .then(({ error }) => {
        if (!alive) return;
        setSaving(false);
        setSaveMessage(error ? 'Theme is saved on this device; account sync failed.' : 'Theme synced to your account. Other appearance controls are saved on this device.');
      });
    return () => { alive = false; };
  }, [prefs, loaded, userId]);

  const update = <K extends keyof Prefs>(key: K, value: Prefs[K]) => setPrefs(current => ({ ...current, [key]: value }));

  return <article className="privacy-card appearance-card">
    <div className="privacy-card-icon"><Palette size={18}/></div>
    <div className="privacy-card-copy">
      <span>APPEARANCE</span><h3>Make the space feel like yours</h3>
      <p>Your theme syncs to your account. Accent, ambient light, density and motion are stored locally on this device.</p>
      <div className="theme-grid">{themes.map(theme => <button type="button" key={theme} className={prefs.theme === theme ? 'selected' : ''} onClick={() => update('theme', theme)} aria-pressed={prefs.theme === theme}><i className={'theme-swatch theme-' + theme}/><span>{theme.replace(/-/g, ' ')}</span></button>)}</div>
      <label className="appearance-control">Accent hue shift <strong>{prefs.hue}°</strong><input type="range" min={-30} max={30} value={prefs.hue} onChange={event => update('hue', Number(event.target.value))}/></label>
      <label className="appearance-control">Ambient light <strong>{prefs.ambient}%</strong><input type="range" min={0} max={100} value={prefs.ambient} onChange={event => update('ambient', Number(event.target.value))}/></label>
      <label className="appearance-control">Density<select value={prefs.density} onChange={event => update('density', event.target.value as Prefs['density'])}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
      <label className="appearance-control">Motion<select value={prefs.motion} onChange={event => update('motion', event.target.value as Prefs['motion'])}><option value="full">Full</option><option value="reduced">Reduced</option><option value="off">Off</option></select></label>
      <button className="privacy-action" onClick={() => setPrefs(defaults)}><RotateCcw size={13}/> Reset appearance</button>
      <small role="status">{saving ? 'Saving theme…' : saveMessage || 'Appearance preferences are ready.'}</small>
    </div>
  </article>;
}
