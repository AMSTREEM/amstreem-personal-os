export const ATLAS_THEMES = ['aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender'] as const;
export type AtlasTheme = typeof ATLAS_THEMES[number] | 'auto';
const aliases: Record<string, AtlasTheme> = {
  system: 'auto', 'shadowed-alchemist':'aurum', 'nocturnal-amethyst':'ember',
  'abyssal-trench':'abyss', 'whispering-woods':'verdant', 'crimson-velvet':'rose-dusk',
  'light-sandstone':'parchment', 'light-porcelain':'porcelain', 'light-sage':'sage-paper',
  'light-lavender':'mist-lavender', 'light-sky':'porcelain'
};
export function normalizeAtlasThemePreference(themeId: string): AtlasTheme {
  const normalized = aliases[themeId] ?? themeId;
  return normalized === 'auto' || (ATLAS_THEMES as readonly string[]).includes(normalized) ? normalized as AtlasTheme : 'aurum';
}
export function resolveAtlasTheme(themeId: string, prefersLight?: boolean): Exclude<AtlasTheme,'auto'> {
  const normalized = normalizeAtlasThemePreference(themeId);
  if (normalized !== 'auto') return normalized;
  const light = prefersLight ?? (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches);
  return light ? 'parchment' : 'aurum';
}
function commitTheme(themeId: string) {
  const effectiveTheme = resolveAtlasTheme(themeId);
  const root = document.documentElement;
  root.dataset.theme = effectiveTheme;
  root.dataset.themePreference = themeId;
  root.style.colorScheme = ['aurum','ember','abyss','verdant','rose-dusk'].includes(effectiveTheme) ? 'dark' : 'light';
  const background = getComputedStyle(root).getPropertyValue('--am-theme-background').trim();
  if (background) {
    root.style.backgroundColor = background;
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', background));
  }
  try { localStorage.setItem('amstreem.theme', themeId); localStorage.setItem('atlas_theme', themeId); } catch {}
  window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: effectiveTheme, preference: themeId } }));
  window.dispatchEvent(new CustomEvent('atlas:themechange', { detail: { theme: effectiveTheme, preference: themeId } }));
  return effectiveTheme;
}
let systemThemeListenerInstalled = false;
if (typeof window !== 'undefined' && window.matchMedia && !systemThemeListenerInstalled) {
  systemThemeListenerInstalled = true;
  window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
    if (document.documentElement.dataset.themePreference === 'auto' || document.documentElement.dataset.themePreference === 'system') commitTheme('auto');
  });
}
export function applyAtlasTheme(themeId: string) { return commitTheme(themeId); }
export function transitionAtlasTheme(themeId: string, x = window.innerWidth / 2, y = window.innerHeight / 2) {
  const root = document.documentElement;
  const reduce = root.dataset.motion === 'reduced' || root.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return commitTheme(themeId);
  root.style.setProperty('--theme-reveal-x', x + 'px');
  root.style.setProperty('--theme-reveal-y', y + 'px');
  const doc = document as Document & { startViewTransition?: (callback: () => void) => { finished: Promise<void> } };
  if (!doc.startViewTransition) return commitTheme(themeId);
  const transition = doc.startViewTransition(() => { commitTheme(themeId); });
  void transition.finished.catch(() => undefined);
  return resolveAtlasTheme(themeId);
}
export function watchAtlasSystemTheme(themeId: string) {
  if (themeId !== 'auto' && themeId !== 'system' || typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const update = () => commitTheme('auto');
  media.addEventListener?.('change', update);
  return () => media.removeEventListener?.('change', update);
}
export function applyAtlasContrast(enabled: boolean) {
  document.documentElement.setAttribute('data-contrast', enabled ? 'high' : 'normal');
  try { localStorage.setItem('atlas-high-contrast', enabled ? 'on' : 'off'); } catch {}
}
export type AtlasMotionPreference = 'system' | 'reduced' | 'full' | 'off';
export function getAtlasMotionPreference(): AtlasMotionPreference {
  try { const value = localStorage.getItem('atlas-motion-preference'); return value === 'reduced' || value === 'full' || value === 'off' ? value : 'system'; } catch { return 'system'; }
}
export function applyAtlasMotionPreference(preference: AtlasMotionPreference) {
  document.documentElement.setAttribute('data-motion', preference);
  try { localStorage.setItem('atlas-motion-preference', preference); } catch {}
  window.dispatchEvent(new CustomEvent('atlas:motion-preference-change', { detail: preference }));
}
