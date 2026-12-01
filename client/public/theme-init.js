(function () {
  try {
    var theme = localStorage.getItem('atlas_theme');
    var dark = ['onyx-contrast','spacex-telemetry','nocturne-violet','crimson-velvet','midnight-bloom','afterglow-amber'];
    var backgrounds = {
      'onyx-contrast':'#0C0C0B',
      'warm-alabaster':'#F8F7F2',
      'spacex-telemetry':'#05070A',
      'nocturne-violet':'#0E0B1D',
      'crimson-velvet':'#14060A',
      'midnight-bloom':'#0A0A1F',
      'afterglow-amber':'#1A082E',
      'rose-gold':'#FFF4EC',
      'steel-sky':'#F1F5F9'
    };
    if (!theme || !backgrounds[theme]) { theme = 'onyx-contrast'; localStorage.setItem('atlas_theme', theme); }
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
