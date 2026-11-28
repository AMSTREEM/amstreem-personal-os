/* Legacy-compatible bootstrap entry point. The canonical inline bootstrap is in index.html. */
(function () {
  try {
    var stored = localStorage.getItem('amstreem.theme') || localStorage.getItem('atlas_theme');
    var aliases = { system: matchMedia('(prefers-color-scheme: light)').matches ? 'parchment' : 'aurum', 'shadowed-alchemist':'aurum', 'nocturnal-amethyst':'ember', 'abyssal-trench':'abyss', 'whispering-woods':'verdant', 'crimson-velvet':'rose-dusk', 'light-sandstone':'parchment', 'light-porcelain':'porcelain', 'light-sage':'sage-paper', 'light-lavender':'mist-lavender', 'light-sky':'porcelain' };
    var theme = aliases[stored] || stored || (matchMedia('(prefers-color-scheme: light)').matches ? 'parchment' : 'aurum');
    var valid = ['aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender'];
    document.documentElement.dataset.theme = valid.indexOf(theme) >= 0 ? theme : 'aurum';
  } catch (_) { document.documentElement.dataset.theme = 'aurum'; }
})();
