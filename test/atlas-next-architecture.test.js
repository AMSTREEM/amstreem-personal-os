const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const server = read('server.js');
const backup = read('workspace-backup.js');
const app = read('client/src/App.tsx');
const shell = read('client/src/components/AtlasV2Shell.tsx');

test('existing workspace snapshots remain readable and new writes use v3', () => {
  for (const version of [1,2,3]) assert.ok(server.includes('personal-os-sqlite-snapshot-v'+version));
  assert.match(server, /schemaVersion:\\s*3/);
});

test('workspace data keeps projects, milestones, calendar, finance and reviews serializable', () => {
  for (const table of ['projects','project_milestones','calendar_events','finance_transactions','reviews']) {
    assert.match(server, new RegExp('CREATE TABLE IF NOT EXISTS '+table));
    assert.ok(backup.includes("'"+table+"'"));
  }
  assert.match(server,/project_id INTEGER REFERENCES projects\\(id\\)/);
  assert.match(server,/goal_id INTEGER REFERENCES goals\\(id\\)/);
});

test('all authenticated destinations use one Atlas shell while Qur’an remains isolated', () => {
  assert.ok(app.includes('<Route element={<AtlasV2Shell />}>'));
  assert.ok(app.includes('<Route path="/quran" element={<AppShell />}>'));
  assert.ok(app.includes('<Route index element={<QuranPage />} />'));
  for (const route of ['/residence','/blueprint','/daily-rhythm','/values','/habits','/actions','/calendar','/goals','/learning-library','/growth','/student-life','/studio','/finance','/focus','/settings']) {
    assert.ok(app.includes('path="'+route+'"'),'Missing route '+route);
  }
});

test('Atlas shell organises the system into four coherent rooms and preserves utilities', () => {
  for (const room of ['Today','Organise','Build','Grow']) assert.ok(shell.includes(room));
  for (const destination of ['/residence','/blueprint','/daily-rhythm','/actions','/goals','/calendar','/focus','/studio','/student-life','/finance','/habits','/learning-library','/growth','/values','/quran','/settings']) {
    assert.ok(shell.includes(destination),'Missing navigation destination '+destination);
  }
  assert.match(shell,/commandOpen/);
  assert.match(shell,/mobileMenuOpen/);
  assert.match(shell,/signOut/);
});

test('Life Constellation uses actual goal, project and learning relationships', () => {
  const blueprint=read('client/src/pages/BlueprintPage.tsx');
  const engines=read('client/src/components/fx/AtlasEngines.tsx');
  assert.match(blueprint,/LifeConstellation/);
  assert.match(blueprint,/api<BlueprintProject\\[]>\\('\\/projects'\\)/);
  assert.match(blueprint,/api<BlueprintPath\\[]>\\('\\/learning\\/paths'\\)/);
  assert.match(engines,/export function LifeConstellation/);
  assert.match(engines,/atlas:constellation-select/);
});

test('Today includes Your Day, In Motion, a daily plan and evening reflection', () => {
  const today=read('client/src/pages/TodayPage.tsx');
  assert.match(today,/YOUR DAY, IN MOTION/);
  assert.match(today,/MORNING ALIGNMENT/);
  assert.match(today,/EVENING SHUTDOWN/);
  assert.match(today,/today-quick-capture/);
  assert.match(today,/DailyArtifact/);
});

test('student and studio workspaces reuse existing learning and project records', () => {
  const student=read('client/src/pages/StudentLifePage.tsx');
  const studio=read('client/src/pages/StudioPage.tsx');
  assert.match(student,/learning/);
  assert.match(student,/tasks/);
  assert.match(studio,/projects/);
});

test('staging Supabase boundary excludes production project identifiers', () => {
  const config=JSON.parse(read('supabase-config.json'));
  const browser=read('public/supabase-config.js');
  assert.doesNotMatch(config.url,/skjxwzmpajdcrfacwoap/);
  assert.match(browser,/yllzeblecyqnncgktnjw/);
  assert.doesNotMatch(browser,/skjxwzmpajdcrfacwoap/);
  assert.match(server,/process\\.env\\.ATLAS_STAGING === 'true'/);
});
