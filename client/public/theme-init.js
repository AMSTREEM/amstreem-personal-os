/* Synchronous same-origin pre-paint bootstrap; colour values live in theme token files. */
(function () {
  try {
    var preference = localStorage.getItem('atlas_theme') || 'aurum';
    var theme = preference === 'system' || preference === 'auto'
      ? (matchMedia('(prefers-color-scheme: light)').matches ? 'parchment' : 'aurum')
      : preference;
    var aliases = { 'shadowed-alchemist':'aurum', 'nocturnal-amethyst':'ember', 'abyssal-trench':'abyss', 'whispering-woods':'verdant', 'crimson-velvet':'rose-dusk', 'light-sandstone':'parchment', 'light-porcelain':'porcelain', 'light-sage':'sage-paper', 'light-lavender':'mist-lavender', 'light-sky':'porcelain' };
    theme = aliases[theme] || theme;
    var dark = ['aurum','ember','abyss','verdant','rose-dusk'];
    var valid = ['aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender'];
    if (valid.indexOf(theme) < 0) theme = 'aurum';
    var root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.themePreference = preference;
    root.setAttribute('data-contrast', localStorage.getItem('atlas-high-contrast') === 'on' ? 'high' : 'normal');
    var motion = localStorage.getItem('atlas-motion-preference');
    root.setAttribute('data-motion', motion === 'reduced' || motion === 'full' || motion === 'off' ? motion : 'system');
    root.style.colorScheme = dark.indexOf(theme) >= 0 ? 'dark' : 'light';
  } catch (_) { document.documentElement.dataset.theme = 'aurum'; }
})();
