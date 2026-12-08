const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('authenticated destinations use the production AppShell', () => {
 const app=read('client/src/App.tsx'),shell=read('client/src/components/AppShell.tsx');
 assert.ok(app.includes('<Route element={<AppShell />}>'));
 assert.ok(app.includes('path="/quran" element={<SuspendedPage><QuranPage /></SuspendedPage>}'));
 assert.ok(app.includes('path="/residence" element={<SuspendedPage><TodayPage /></SuspendedPage>}'));
 for(const d of ["label: 'Home'","label: 'Actions'","label: 'Goals'","label: 'Focus'","label: 'Growth'","label: 'Calendar'","Life Blueprint","Daily Rhythm","Student Life","Studio","Finance"])assert.ok(shell.includes(d));
});

test('new shell exposes all four rooms, specialist Qur’an access, and account controls', () => {
  const shell = read('client/src/components/AppShell.tsx');
  for (const route of ['/residence', '/blueprint', '/daily-rhythm', '/values', '/habits', '/actions', '/calendar', '/goals', '/learning-library', '/growth', '/quran', '/settings']) {
    assert.ok(shell.includes(route), 'missing navigation destination: ' + route);
  }
  assert.match(shell, /role === 'admin'/);
  assert.match(shell, /signOut\(\)/);
  assert.match(shell, /setCommandOpen/);
});

test('Atlas v2 shell is responsive and uses namespaced design tokens', () => {
  const css = read('client/src/design/shell.css');
  assert.match(css, /\.a-shell/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /\.a-mobile-bar/);
  assert.match(css, /\.a-command-backdrop/);
  assert.match(css, /var\(--a-bg\)/);
  assert.match(css, /var\(--a-surface-1\)/);
});
