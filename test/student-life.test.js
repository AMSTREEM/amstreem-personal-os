import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Student Life is a first-class view over the existing learning and task records', async () => {
  const [app, shell, page, css] = await Promise.all([
    readFile(new URL('../client/src/App.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/components/AtlasV2Shell.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/pages/StudentLifePage.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/pages/student-life.css', import.meta.url), 'utf8')
  ]);
  assert.match(app, /path="\/student-life"/);
  assert.match(shell, /to: '\/student-life'/);
  assert.match(page, /api<Assignment\[]>\('\/tasks'\)/);
  assert.match(page, /api<Course\[]>\('\/learning\/paths'\)/);
  assert.match(page, /category:'Academic'/);
  assert.match(page, /\/tasks\/'\+task\.id/);
  assert.match(css, /\.atlas-v2 \.a-student/);
  assert.match(css, /prefers-reduced-motion/);
});
