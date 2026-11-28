export function resolveAtlasTheme(themeId: string, prefersLight?: boolean) {
  const themes = ['shadowed-alchemist','nocturnal-amethyst','abyssal-trench','whispering-woods','crimson-velvet','light-porcelain','light-sandstone','light-sage','light-lavender','light-sky'];
  if (themeId !== 'system') return themes.includes(themeId) ? themeId : 'shadowed-alchemist';
  const light = prefersLight ?? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches);
  return light ? 'light-porcelain' : 'shadowed-alchemist';
}

export function applyAtlasTheme(themeId: string) {
  const effectiveTheme = resolveAtlasTheme(themeId);
  const root = document.documentElement;
  root.setAttribute('data-theme', effectiveTheme);
  root.setAttribute('data-theme-preference', themeId);
  const background = getComputedStyle(root).getPropertyValue('--am-theme-background').trim();
  root.style.colorScheme = effectiveTheme.startsWith('light-') ? 'light' : 'dark';
  if (background) {
    root.style.backgroundColor = background;
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', background));
  }
  try { localStorage.setItem('atlas_theme', themeId); } catch {}
  return effectiveTheme;
}

export function watchAtlasSystemTheme(themeId: string) {
  if (themeId !== 'system' || typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const update = () => applyAtlasTheme('system');
  media.addEventListener?.('change', update);
  return () => media.removeEventListener?.('change', update);
}

export function applyAtlasContrast(enabled: boolean) {
  const root = document.documentElement;
  root.setAttribute('data-contrast', enabled ? 'high' : 'normal');
  try { localStorage.setItem('atlas-high-contrast', enabled ? 'on' : 'off'); } catch {}
}

export type AtlasMotionPreference = 'system' | 'reduced' | 'full';
export function getAtlasMotionPreference(): AtlasMotionPreference {
  try {
    const value = localStorage.getItem('atlas-motion-preference');
    return value === 'reduced' || value === 'full' ? value : 'system';
  } catch { return 'system'; }
}
export function applyAtlasMotionPreference(preference: AtlasMotionPreference) {
  document.documentElement.setAttribute('data-motion', preference);
  try { localStorage.setItem('atlas-motion-preference', preference); } catch {}
  window.dispatchEvent(new CustomEvent('atlas:motion-preference-change', { detail: preference }));
}
