import { useEffect, useState } from 'react';
import { Palette, RotateCcw, Check, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';

const themes = [
  { id: 'aurum', name: 'Aurum', mood: 'Warm graphite · champagne', light: false },
  { id: 'ember', name: 'Ember', mood: 'Charcoal · copper', light: false },
  { id: 'abyss', name: 'Abyss', mood: 'Deep ocean · ice', light: false },
  { id: 'verdant', name: 'Verdant', mood: 'Forest · soft lime', light: false },
  { id: 'rose-dusk', name: 'Rose Dusk', mood: 'Plum · rose quartz', light: false },
  { id: 'parchment', name: 'Parchment', mood: 'Warm paper · antique gold', light: true },
  { id: 'porcelain', name: 'Porcelain', mood: 'Cool white · cobalt', light: true },
  { id: 'sage-paper', name: 'Sage Paper', mood: 'Botanical · evergreen', light: true },
  { id: 'blush-linen', name: 'Blush Linen', mood: 'Soft linen · berry', light: true },
  { id: 'mist-lavender', name: 'Mist Lavender', mood: 'Lavender · violet', light: true },
] as const;
type ThemeId = typeof themes[number]['id'];
type Prefs = { theme: string; hue: number; ambient: number; density: 'comfortable' | 'compact'; motion: 'full' | 'reduced' | 'off' };
const defaults: Prefs = { theme: 'aurum', hue: 0, ambient: 35, density: 'comfortable', motion: 'full' };

function read(): Prefs {
  try {
    const value = JSON.parse(localStorage.getItem('amstreem.appearance.v1') || '{}') as Partial<Prefs>;
    return {
      theme: themes.some(item => item.id === value.theme) ? value.theme! : defaults.theme,
      hue: Number.isFinite(value.hue) ? Math.max(-30, Math.min(30, value.hue!)) : defaults.hue,
      ambient: Number.isFinite(value.ambient) ? Math.max(0, Math.min(100, value.ambient!)) : defaults.ambient,
      density: value.density === 'compact' ? 'compact' : 'comfortable',
      motion: value.motion === 'reduced' || value.motion === 'off' ? value.motion : 'full',
    };
  } catch { return defaults; }
}

function apply(prefs: Prefs) {
  const root = document.documentElement;
  root.setAttribute('data-theme', prefs.theme);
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
        if (data?.theme && themes.some(item => item.id === data.theme)) setPrefs(current => ({ ...current, theme: data.theme }));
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
  const chooseTheme = (theme: ThemeId) => {
    // Apply before React state and before the asynchronous account write.
    document.documentElement.setAttribute('data-theme', theme);
    window.dispatchEvent(new CustomEvent('amstreem:theme-change', { detail: theme }));
    setPrefs(current => ({ ...current, theme }));
  };

  return <article className="privacy-card appearance-card spatial-appearance">
    <div className="privacy-card-icon"><Palette size={18}/></div>
    <div className="privacy-card-copy">
      <span>APPEARANCE SYSTEM</span><h3>Choose your environment</h3>
      <p>Ten coordinated environments. Every selection is applied instantly; account sync continues in the background.</p>
      <div className="theme-grid spatial-theme-grid">
        {themes.map(theme => <button type="button" key={theme.id} className={prefs.theme === theme.id ? 'selected' : ''} onClick={() => chooseTheme(theme.id)} aria-pressed={prefs.theme === theme.id} aria-label={'Apply ' + theme.name + ' theme'}>
          <span className={'theme-preview theme-preview-' + theme.id} aria-hidden="true">
            <i className="preview-layer preview-layer-back"/><i className="preview-layer preview-layer-mid"/><i className="preview-layer preview-layer-front"/>
            <i className="preview-accent"/><i className="preview-claim preview-claim-observed"/><i className="preview-claim preview-claim-suspected"/><i className="preview-claim preview-claim-recommended"/>
          </span>
          <span className="theme-card-meta"><strong>{theme.name}</strong><small>{theme.mood}</small></span>
          {prefs.theme === theme.id && <span className="theme-selected-mark"><Check size={13}/></span>}
        </button>)}
      </div>
      <div className="appearance-preview-caption"><Sparkles size={13}/> Live workspace preview · background depth · accent glow · AI claim ink</div>
      <label className="appearance-control">Accent hue shift <strong>{prefs.hue}°</strong><input type="range" min={-30} max={30} value={prefs.hue} onChange={event => update('hue', Number(event.target.value))}/></label>
      <label className="appearance-control">Ambient light <strong>{prefs.ambient}%</strong><input type="range" min={0} max={100} value={prefs.ambient} onChange={event => update('ambient', Number(event.target.value))}/></label>
      <label className="appearance-control">Density<select value={prefs.density} onChange={event => update('density', event.target.value as Prefs['density'])}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
      <label className="appearance-control">Motion<select value={prefs.motion} onChange={event => update('motion', event.target.value as Prefs['motion'])}><option value="full">Full</option><option value="reduced">Reduced</option><option value="off">Off</option></select></label>
      <button className="privacy-action" onClick={() => { document.documentElement.setAttribute('data-theme', defaults.theme); setPrefs(defaults); }}><RotateCcw size={13}/> Reset appearance</button>
      <small role="status" aria-live="polite">{saving ? 'Saving theme…' : saveMessage || 'Appearance preferences are ready.'}</small>
    </div>
  </article>;
}
