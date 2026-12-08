const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('Qur’an remains isolated from the production-style Home and specialist feature routes', () => {
 const app=read('client/src/App.tsx'),shell=read('client/src/components/AppShell.tsx'),quran=read('client/src/pages/QuranPage.tsx');
 assert.ok(app.includes('<Route element={<AppShell />}>')); assert.ok(app.includes('path="/quran" element={<SuspendedPage><QuranPage /></SuspendedPage>}'));
 assert.match(quran,/QuranMushafReader/); assert.match(shell,/to="\/quran"/); assert.match(shell,/More personal tools/); assert.doesNotMatch(quran,/atlas-v2 a-/);
});

test('Qur\'an reader files and global legacy stylesheet remain unchanged by v2 styling', () => {
  const main = read('client/src/main.tsx');
  const styles = read('client/src/styles.css');
  assert.match(main, /import '\.\/styles\.css';/);
  assert.doesNotMatch(main, /import '\.\/design\/(?:shell|pages\/.*)\.css';/);
  const shellComponent = read('client/src/components/AtlasV2Shell.tsx');
  const shellStyles = read('client/src/design/shell.css');
  assert.match(shellComponent, /import '..\/design\/shell\.css';/);
  assert.match(shellStyles, /\.a-shell/);
  assert.ok(styles.includes('.quran') || styles.includes('quran'));
});
