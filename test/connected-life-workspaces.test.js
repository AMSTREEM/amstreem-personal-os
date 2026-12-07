import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Student Life reuses learning paths, assignments and study sessions', async () => {
  const [app, shell, page] = await Promise.all([
    readFile(new URL('../client/src/App.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/components/AtlasV2Shell.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/pages/StudentLifePage.tsx', import.meta.url), 'utf8')
  ]);
  assert.match(app, /path="\/student-life"/);
  assert.match(shell, /to: '\/student-life'/);
  assert.match(page, /api<Course\[]>\('\/learning\/paths'\)/);
  assert.match(page, /category:'Academic'/);
  assert.match(page, /api<Session\[]>\('\/sessions'\)/);
});

test('Studio connects business goals to projects and actions without adding a separate CRM', async () => {
  const [app, shell, page] = await Promise.all([
    readFile(new URL('../client/src/App.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/components/AtlasV2Shell.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/pages/StudioPage.tsx', import.meta.url), 'utf8')
  ]);
  assert.match(app, /path="\/studio"/);
  assert.match(shell, /to: '\/studio'/);
  assert.match(page, /category:'Business'/);
  assert.match(page, /api<Project\[]>\('\/projects'\)/);
  assert.match(page, /project_id:actionProject/);
  assert.match(page, /not a team CRM/);
});
