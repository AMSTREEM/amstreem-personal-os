(function () {
  try {
    var theme = localStorage.getItem('atlas_theme');
    var dark = ['obsidian-graphite', 'nordic-slate', 'deep-emerald'];
    var backgrounds = {
      'obsidian-graphite': '#09090B',
      'nordic-slate': '#080C10',
      'swiss-alabaster': '#F7F6F2',
      'deep-emerald': '#070D0B'
    };
    if (!theme || !backgrounds[theme]) { theme = 'obsidian-graphite'; localStorage.setItem('atlas_theme', theme); }
    if (theme && backgrounds[theme]) {
      var root = document.documentElement;
      root.setAttribute('data-theme', theme);
      root.style.colorScheme = dark.indexOf(theme) >= 0 ? 'dark' : 'light';
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', backgrounds[theme]);
      root.style.backgroundColor = backgrounds[theme];
    }
  } catch (_) {}
})();
