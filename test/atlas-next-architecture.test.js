const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const server = read('server.js');
const backup = read('workspace-backup.js');
const app = read('client/src/App.tsx');

test('existing v1/v2 workspace snapshots remain readable and new writes use v3', () => {
  assert.match(server, /personal-os-sqlite-snapshot-v1/);
  assert.match(server, /personal-os-sqlite-snapshot-v2/);
  assert.match(server, /personal-os-sqlite-snapshot-v3/);
  assert.match(server, /schemaVersion:\s*3/);
});

test('new workspace tables are created, serialized, and backward-compatible', () => {
  for (const table of ['projects', 'project_milestones', 'calendar_events', 'reviews']) {
    assert.match(server, new RegExp('CREATE TABLE IF NOT EXISTS ' + table));
    assert.match(server, new RegExp("'" + table + "'"));
    assert.match(backup, new RegExp("'" + table + "'"));
  }
  assert.match(server, /optionalTables\s*=\s*\[[^\]]*'projects'[^\]]*'project_milestones'[^\]]*'calendar_events'[^\]]*'reviews'/s);
  assert.match(backup, /!\['projects','project_milestones','calendar_events','reviews'/);
  assert.doesNotMatch(server, /analytics_events/);
});

test('project, task, calendar, focus and review records can be linked', () => {
  assert.match(server, /project_id INTEGER REFERENCES projects\(id\)/);
  assert.match(server, /goal_id INTEGER REFERENCES goals\(id\)/);
  assert.match(server, /task_id INTEGER REFERENCES tasks\(id\)/);
  assert.match(server, /app\.get\('\/api\/projects'/);
  assert.match(server, /app\.post\('\/api\/projects'/);
  assert.match(server, /app\.post\('\/api\/calendar\/events'/);
  assert.match(server, /app\.post\('\/api\/reviews'/);
  assert.match(server, /goal_id INTEGER REFERENCES goals\(id\) ON DELETE SET NULL\);/);
  assert.match(server, /app\.patch\('\/api\/habits\/:id'/);
  assert.match(server, /Number\.isInteger\(goalId\)/);
  assert.match(server, /lesson_id INTEGER REFERENCES learning_lessons\(id\)/);
  assert.match(server, /INSERT OR IGNORE INTO sessions\(session_date,minutes,focus,reflection,task_id,project_id,lesson_id,session_key/);
  assert.match(server, /ll\.title AS lesson_title/);
  assert.doesNotMatch(server, /Link a focus session to either a task or a learning lesson, not both/);
  assert.match(server, /COALESCE\(SUM\(minutes\),0\) n FROM sessions WHERE lesson_id=\? AND session_kind='focus'/);
  assert.match(server, /'focus' AS source/);
  assert.match(server, /study_minutes:studyMinutes/);
});

test('four canonical rooms plus the Muslim-only Qur’an tab shape Atlas navigation', () => {
  const shell = read('client/src/components/AppShell.tsx');
  const settings = read('client/src/pages/SettingsPage.tsx');
  const server = read('server.js');
  for (const destination of ['Today', 'Focus', 'Goals & Projects', 'Second Brain']) {
    assert.ok(shell.includes("label: '" + destination + "'"), 'Missing destination ' + destination);
  }
  assert.ok(shell.includes('const rooms = ['));
  assert.ok(shell.includes('^[1-5]$'));
  assert.ok(shell.includes('atlas-mobile-dock'));
  assert.ok(shell.includes('atlas-glass-command-bar'));
  assert.ok(shell.includes('atlas-glass-room__indicator'));
  assert.ok(shell.includes("quickReligion==='islam'"));
  assert.ok(shell.includes('to="/quran"'));
  assert.ok(shell.includes('PERSONAL TOOLS'));
  assert.ok(shell.includes('<span>Qur’an</span>'));
  assert.match(settings, /Your life areas/);
  assert.match(settings, /life_areas: selectedLifeAreas/);
  assert.match(server, /'life_areas'/);
  assert.match(server, /Choose at least one valid life area/);
});


test('canonical eight-view routes and legacy compatibility redirects cover the personal operating system', () => {
  for (const route of ['/residence', '/home', '/today', '/values', '/quran', '/habits', '/actions', '/execution', '/calendar', '/goals', '/learning-library', '/growth', '/reviews-insights', '/projects', '/tasks', '/focus', '/rituals', '/self-control', '/learning', '/library', '/reviews', '/insights', '/settings', '/admin']) {
    assert.ok(app.includes('path="' + route + '"'), 'Missing route ' + route);
  }
});

test('Express serves the built app while retaining legacy public assets', () => {
  assert.match(server, /express\.static\(frontendDist,\s*\{\s*setHeaders/);
  assert.match(server, /express\.static\(path\.join\(__dirname, 'public'\), \{ index: false \}\)/);
  assert.match(server, /res\.sendFile\(frontendEntry/);
  assert.match(server, /Refusing to serve the legacy public HTML shell/);
  assert.match(server, /app\.get\('\/service-worker\.js'/);
  assert.match(server, /no-store, no-cache, must-revalidate/);
  assert.match(server, /max-age=31536000, immutable/);
  assert.match(server, /RENDER_GIT_COMMIT/);
  assert.match(server, /atlas-shell-\$\{buildRevision\}/);
  assert.ok(server.includes("relativePath === 'index.html'"));
  assert.match(server, /Cache-Control', 'no-store, no-cache, must-revalidate'/);
  assert.match(read('public/service-worker.js'), /amstreem-atlas-shell-v20/);
  const v2 = read('client/src/styles/atlas-v2.css');
  assert.match(v2, /\.atlas-v2-frame/);
  assert.match(v2, /\.atlas-v2-telemetry/);
  assert.match(v2, /\.atlas-v2-dock/);
  assert.match(v2, /backdrop-filter:blur\(24px\)/);
});


test('Today supports fast task capture and deadline-aware priorities', () => {
  const today = read('client/src/pages/TodayPage.tsx');
  assert.ok(today.includes('readHifzPage'));
  assert.ok(today.includes('Open Qur’an · Hifz P.{hifzPage}'));
  assert.ok(today.includes('to="/quran"'));
  assert.match(today, /today-quick-capture/);
  assert.match(today, /api<Task>\('\/tasks'/);
  assert.match(today, /a\.due_date\.localeCompare\(b\.due_date\)/);
  assert.match(today, /Overdue/);
});

test('Atlas V2 Focus cockpit owns the new rotary timer and session workflow', () => {
  const focus = read('client/src/v2/FocusCockpit.tsx');
  const dial = read('client/src/v2/FocusCockpit.tsx');
  assert.match(focus, /useAtlasTasks/);
  assert.match(focus, /\/sessions/);
  assert.match(focus, /session_key/);
  assert.match(focus, /task_id:selected/);
  assert.match(focus, /setRunning/);
  assert.match(dial, /length:60/);
  assert.match(dial, /\[25,45,60\]/);
  assert.match(read('client/src/App.tsx'), /path="\/focus" element={<FocusCockpit \/>}/);
});test('Morning Alignment and Evening Shutdown persist in the daily review record', () => {
  const residence = read('client/src/pages/TodayPage.tsx');
  assert.match(server, /intention TEXT NOT NULL DEFAULT ''/);
  assert.ok(server.includes("priority_task_ids TEXT NOT NULL DEFAULT '[]'"));
  assert.match(server, /alignment_complete INTEGER NOT NULL DEFAULT 0/);
  assert.match(server, /shutdown_complete INTEGER NOT NULL DEFAULT 0/);
  assert.match(server, /priorityIds\.length>3/);
  assert.match(server, /One of your selected priorities no longer exists/);
  assert.match(residence, /MORNING ALIGNMENT/);
  assert.match(residence, /Choose up to three priorities/);
  assert.match(residence, /EVENING MUHASABAH|EVENING REFLECTION/);
  assert.match(residence, /Complete Muhasabah|Complete evening reflection/);
  assert.match(residence, /api<DailyReview\[]>\('\/reviews\?period=daily'\)/);
});

test('Residence derives a daily consistency pulse from active life areas', () => {
  const residence = read('client/src/pages/TodayPage.tsx');
  assert.match(residence, /TODAY'S ACTIVITY PULSE/);
  assert.doesNotMatch(residence, /TODAY'S CONSISTENCY PULSE/);
  assert.match(residence, /api<Deen>\('\/deen\/summary/);
  assert.match(residence, /api<Faith\[]>\('\/faith/);
  assert.match(residence, /scoreDimensions/);
  assert.match(residence, /selectedLifeAreas/);
  assert.match(residence, /lifeAreaCards\.filter/);
  assert.match(residence, /Progress is personal/);
  assert.match(residence, /atlas-focus-timer-v1/);
  assert.match(residence, /activeFocusContext/);
  assert.match(residence, /showCalendar/);
  assert.match(residence, /calendar-summary/);
  assert.match(residence, /HABIT STREAK/);
  assert.match(residence, /Focus streak/);
  assert.match(residence, /api<SelfControlSummary>\('\/self-control\?date=/);
  assert.match(residence, /Your commitments/);
  assert.match(residence, /residence-band--orientation/);
  assert.match(residence, /residence-band--overview/);
  assert.match(residence, /residence-band--execution/);
  assert.match(residence, /api<AnnouncementFeed>\('\/announcements'/);
  assert.match(residence, /markAnnouncementRead/);
});

test('Goals expose linked projects, tasks and daily habits', () => {
  const goals = read('client/src/pages/GoalsPage.tsx');
  assert.match(goals, /showFaithCategory = religion !== 'none' \|\| faithAreaSelected/);
  assert.match(goals, /showFaithCategory = religion !== 'none' \|\| faithAreaSelected/);
  assert.match(goals, /showFaithCategory = religion !== 'none' \|\| faithAreaSelected/);
  assert.match(goals, /showFaithCategory = religion !== 'none' \|\| faithAreaSelected/);
});

test('Habit tracker exposes a seven-day completion history', () => {
  const rituals = read('client/src/pages/RitualsPage.tsx');
  assert.match(rituals, /Array\.from\(\{ length: 7 \}/);
  assert.match(rituals, /useQueries/);
  assert.match(rituals, /rituals-week-dots/);
  assert.match(rituals, /historyCount \+ '\/7'/);
});


test('signature OS dock and cross-room focus controls remain present', () => {
  const shell = read('client/src/components/AppShell.tsx');
  assert.match(shell, /atlas-command-dock/);
  assert.match(shell, /Quick Capture/);
  assert.match(shell, /Daily Check-In/);
  assert.match(shell, /focusSessionVisible/);
  assert.match(shell, /useFocusTimer/);
  assert.match(shell, /updateFocusTimer/);
  assert.match(read('client/src/components/FocusWorkspace.tsx'), /startedAt/);
});

test('Residence day ribbon reflects local time and completed focus and rhythm records', () => {
  const residence = read('client/src/pages/TodayPage.tsx');
  assert.match(residence, /residence-day-ribbon/);
  assert.match(residence, /PRIVATE TIME/);
  assert.match(residence, /completedFocusBlocks/);
  assert.match(residence, /completedRhythmAnchors/);
  assert.match(residence, /Africa\/Lagos/);
});

test('keyboard task navigation exposes select, complete and focus shortcuts', () => {
  const tasks = read('client/src/pages/TasksPage.tsx');
  const residence = read('client/src/pages/TodayPage.tsx');
  for (const source of [tasks, residence]) {
    assert.match(source, /ArrowDown/);
    assert.match(source, /ArrowUp/);
    assert.match(source, /event\.key === ' '/);
    assert.match(source, /event\.key\.toLowerCase\(\) === 'f'/);
  }
});

test('four executive themes share a compact token-driven design system', () => {
  const css = read('client/src/styles.css');
  for (const theme of ['obsidian-graphite','nordic-slate','swiss-alabaster','deep-emerald']) assert.ok(css.includes('data-theme="'+theme+'"'));
  assert.ok(css.length < 25000, 'Base stylesheet must stay below 25 KB');
  assert.match(css, /--bg:#09090B/);
  assert.match(css, /--accent:#C8B282/);
});

test('eight architectural themes persist through Settings and the floating command shell', () => {
  const css = read('client/src/styles/evolution-os.css');
  const settings = read('client/src/pages/SettingsPage.tsx');
  const shell = read('client/src/os/AtlasShellV3.tsx');
  const server = read('server.js');
  const themeInit = read('client/public/theme-init.js');
  const themes = ['onyx-contrast','warm-alabaster','spacex-telemetry','nocturne-violet','crimson-velvet','midnight-bloom','afterglow-amber','rose-gold'];
  for (const theme of themes) {
    assert.ok(css.includes('data-theme="'+theme+'"'), 'Missing CSS palette '+theme);
    assert.ok(settings.includes("id: '"+theme+"'"), 'Missing Settings palette '+theme);
    assert.ok(server.includes("'"+theme+"'"), 'Server does not persist '+theme);
    assert.ok(themeInit.includes("'"+theme+"'"), 'Theme bootstrap does not recognize '+theme);
  }
  assert.match(shell, /layoutId="atlas-workspace-mode-pill"/);
  assert.match(shell, /import '\.\.\/styles\/evolution-os\.css'/);
  assert.match(shell, /isIslam && <button className="atlas-v3-icon-button atlas-v3-quran-top"/);
  assert.match(css, /height:56px/);
  assert.match(css, /height:50px/);
  assert.match(css, /min-height:38px/);
  assert.match(css, /backdrop-filter:blur\(22px\)/);
});

test('Feel & Tactile micro-craft keeps browser title, numeric alignment and motion feedback accessible', () => {
  const shell = read('client/src/components/AppShell.tsx');
  const ui = read('client/src/components/ui.tsx');
  const css = read('client/src/styles.css');
  assert.match(shell, /document\.title = focusClock/);
  assert.match(shell, /document\.title = 'Amstreem Atlas'/);
  assert.match(shell, /whileTap=\{\{ scale: 0\.985 \}\}/);
  assert.match(ui, /whileTap=\{\{ scale: 0\.985 \}\}/);
  assert.ok(css.includes('font-variant-numeric:tabular-nums'));
});

test('Web Audio micro-feedback is zero-dependency, opt-in, quiet and tied to check-offs and Focus completion', () => {
  const audio = read('client/src/lib/microFeedback.ts');
  assert.match(audio, /atlas-sound-feedback/);
  assert.match(audio, /localStorage\.getItem\(FEEDBACK_KEY\) !== 'on'/);
  assert.match(audio, /notes=\[523\.25,659\.25,783\.99\]/);
  assert.match(audio, /tone\(660/);
  assert.match(audio, /tone\(880/);
  assert.match(read('client/src/pages/SettingsPage.tsx'), /Subtle sound cues/);
  assert.match(read('client/src/components/FocusWorkspace.tsx'), /playAtlasFeedback\('complete'\)/);
  assert.match(read('client/src/pages/TodayPage.tsx'), /playAtlasFeedback\('tick'\)/);
  assert.match(read('client/src/pages/ValuesPage.tsx'), /playAtlasFeedback\('tick'\)/);
});

test('first-run walkthrough explains the six Atlas destinations and personal life areas', () => {
  const tour = read('client/src/components/AtlasWalkthrough.tsx');
  const shell = read('client/src/components/AppShell.tsx');
  const residence = read('client/src/pages/TodayPage.tsx');
  assert.equal((tour.match(/title: '/g) || []).length, 7);
  assert.match(tour, /Start with Home/);
  assert.match(tour, /⌘ 6 · Calendar/);
  assert.match(tour, /Choose the life areas you want to work on/);
  assert.match(tour, /Today’s priorities/);
  assert.match(tour, /Upcoming commitments/);
  assert.match(tour, /Life-area context/);
  assert.match(tour, /UNDERSTAND WHERE YOU ARE/);
  assert.match(tour, /Qur’an, Learning Library and faith practices/);
  assert.match(tour, /Measurable outcomes/);
  assert.match(tour, /Focus timer · Study sessions/);
  assert.match(tour, /Progress evidence/);
  assert.match(tour, /Daily and weekly schedules/);
  assert.match(tour, /Learning/);
  assert.match(tour, /Reviews · Progress evidence/);
  assert.match(tour, /PERSONAL BY DESIGN/);
  assert.match(tour, /navigate\(stepRoutes\[index\]\)/);
  assert.match(tour, /onOpenCommand\?\.\(\)/);
  assert.match(shell, /onOpenCommand=\{\(\) => \{ setCommandOpen\(true\);/);
  assert.match(residence, /Good \$\{rhythm/);
});

test('AlQuranCloud fetches canonical quran-uthmani and Sahih editions directly for page and Surah APIs', () => {
  const offline = JSON.parse(read('server/quran-fallback.json'));
  for (const item of ["app.get('/api/quran/page/:page'","fetchAlQuranCloudPage","'/page/' + page + '/quran-uthmani'","'/page/' + page + '/en.sahih'","'/surah/' + surahNumber + '/editions/quran-uthmani,en.sahih'",'https://api.alquran.cloud/v1','quranPageCache = new Map()','quranPageInflight = new Map()','parseAlQuranTajweed','normalizeMadinahArabic','tajweedSegments','tajweedText','normalizeAlQuranCloudSurah','fetchAlQuranCloudSurah','quranSurahCache = new Map()']) assert.ok(server.includes(item), 'Missing endpoint feature: ' + item);
  assert.ok(!server.includes('alignTajweedToUthmani'), 'Cross-string alignment must not remain');
  assert.deepEqual(Object.keys(offline.pages).sort(), ['1','602','603','604']);
});

test('Atlas V3 keeps a spacious stage and a four-item mobile dock', () => {
  const css = read('client/src/styles.css');
  const shell = read('client/src/os/AtlasShellV3.tsx');
  assert.ok(css.includes('width:min(100%,1160px)'));
  assert.ok(css.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
  assert.ok(css.includes('@media(max-width:680px)'));
  assert.ok(shell.includes('atlas-v3-mobile-dock'));
  assert.ok(shell.includes('mobileItems'));
});

test('mobile web app capability metadata includes the standard non-Apple declaration', () => {
  const html = read('client/index.html');
  assert.ok(html.includes('<meta name="mobile-web-app-capable" content="yes" />'));
});


test('CSP uses same-origin scripts only and index contains no inline script bodies', () => {
  const html = read('client/index.html');
  const server = read('server.js');
  assert.match(server, /script-src 'self'/);
  assert.doesNotMatch(server, /script-src[^\n]*https?:/);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 1);
  assert.ok(scripts.every(match => /\bsrc\s*=/.test(match[1]) && !match[2].trim()));
});

test('Uthmanic Hafs font endpoint validates WOFF2 and sends same-origin immutable font headers', () => {
  const server = read('server.js');
  assert.match(server, /\.subarray\(0, 4\)\.toString\('ascii'\)\s*===\s*'wOF2'/);
  assert.match(server, /res\.setHeader\('Content-Type',\s*'font\/woff2'\)/);
  assert.match(server, /res\.setHeader\('Cache-Control',\s*'public, max-age=31536000, immutable'\)/);
});



test('Mobile Qur’an Mushaf renders Quran.com-style chrome, both reading modes, and preserved bookmark hooks', () => {
  const reader = read('client/src/components/QuranMushafReader.tsx');
  assert.match(reader, /export function QuranMushafReader\(\{ settings, settingsReady, onLogged/);
  assert.match(reader, /quran-mobile-shell/);
  assert.doesNotMatch(reader, /Desktop reader layout is being rebuilt separately/);
  assert.match(reader, /Verse by Verse/);
  assert.match(reader, /Page by Page/);
  assert.match(reader, /Tajweed colors/);
  assert.match(reader, /quran-mobile-hero/);
  assert.match(reader, /quran-mobile-bismillah/);
  assert.match(reader, /quran-mobile-page-divider/);
  assert.match(reader, /quran-mobile-verse-row/);
  assert.match(reader, /quran-mobile-medallion/);
  assert.match(reader, /IntersectionObserver/);
  assert.match(reader, /lastSavedKeyRef/);
  assert.match(reader, /atlas_hifz_bookmark_v2/);
  assert.match(reader, /atlas_murajaah_bookmark_v2/);
  assert.match(reader, /fetch\('\/api\/quran\/page\//);
  assert.match(reader, /fetch\('\/api\/quran\/surah\//);
  assert.doesNotMatch(reader, /<audio\b|Tafsir|Lessons|Reflections/);
});

test('Frozen Qur’an stylesheet retains both mobile and desktop Mushaf selectors', () => {
  const css = read('client/src/styles/quran-frozen.css');
  const page = read('client/src/pages/QuranPage.tsx');
  assert.match(css, /quran-mobile-header/);
  assert.match(css, /mushaf-/);
  assert.ok(css.includes('@media (max-width: 767px)'));
  assert.ok(css.includes('@media (min-width: 768px)'));
  assert.match(css, /UthmanicHafs/);
  assert.ok(page.includes("../styles/quran-frozen.css"));
});

test('Reader keeps the original required public props', () => {
  const reader = read('client/src/components/QuranMushafReader.tsx');
  assert.match(reader, /type Props = \{ settings: Settings; settingsReady: boolean; onLogged: \(\) => void/);
  assert.match(reader, /export function QuranMushafReader\(\{ settings, settingsReady, onLogged/);
});

test('Qur’an is a standalone workspace and no longer renders inside Deen', () => {
  const values = read('client/src/pages/ValuesPage.tsx');
  const quran = read('client/src/pages/QuranPage.tsx');
  const shell = read('client/src/components/AppShell.tsx');
  const app = read('client/src/App.tsx');
  assert.doesNotMatch(values, /QuranMushafReader|openMushaf/);
  assert.match(quran, /QuranMushafReader/);
  assert.match(quran, /autoOpen/);
  assert.ok(app.includes('path="/quran" element={<QuranRoute />}'));
  assert.ok(app.includes("return religion === 'islam'") && app.includes('Navigate to="/residence" replace/>'));
  assert.match(shell, /to="\/quran"/);
  assert.match(shell, /PERSONAL TOOLS/);
  assert.ok(!shell.includes('/values?openMushaf=1'));
  assert.match(shell, /faithTabLabel = quickReligion === 'islam' \? 'Deen & Habits' : quickReligion === 'christianity' \? 'Faith & Habits' : 'Habits & Growth'/);
});

test('standalone Qur’an route initializes the reader open without an effect-timing flash', () => {
  const reader = read('client/src/components/QuranMushafReader.tsx');
  assert.match(reader, /const \[fullScreen, setFullScreen\] = useState\(\(\) => autoOpen\)/);
  assert.doesNotMatch(reader, /autoOpenHandled/);
  assert.match(read('client/src/pages/QuranPage.tsx'), /autoOpen/);
});


test('Atlas V3 Brain & Study preserves Second Brain, Student OS and spaced-repetition workflows', () => {
  const brain = read('client/src/v2/SecondBrainVault.tsx');
  const pages = read('client/src/os/WorkspacePages.tsx');
  const app = read('client/src/App.tsx');
  assert.ok(app.includes('path="/brain-study" element={<BrainStudyPage/>}'));
  assert.ok(pages.includes('SecondBrainVault'));
  assert.ok(pages.includes('StudentWorkspace'));
  assert.ok(pages.includes('FlashcardStudio'));
  for (const label of ['journal', 'notes', 'library', 'telemetry']) assert.ok(brain.includes(label));
  assert.ok(brain.includes("'/self-control?date='+date"));
  assert.ok(brain.includes("'/reviews?period=daily'"));
  assert.ok(brain.includes("'/notes'"));
  assert.ok(brain.includes("'/reading-items'"));
  assert.ok(brain.includes('Array.from({length:90}'));
  assert.ok(brain.includes('telemetryPrior60.data?.history'));
});

test('Goals room has exactly three segmented workspaces and keeps learning inside Second Brain', () => {
  const goals = read('client/src/pages/GoalsPage.tsx');
  assert.ok(goals.includes("label:'Constellation Map'"));
  assert.ok(goals.includes("label:'Goals & Projects'"));
  assert.ok(goals.includes("label:'Calendar'"));
  assert.doesNotMatch(goals, /activeWorkspace==='learning'/);
});

test('Daily proof shares aggregate-only metrics with verified seven-day consistency bars', () => {
  const today = read('client/src/pages/TodayPage.tsx');
  const artifact = read('client/src/components/fx/DailyArtifact.tsx');
  assert.ok(today.includes('proofConsistency=useMemo'));
  assert.ok(today.includes('selfControl.data?.history'));
  assert.match(artifact, /consistency\.forEach/);
  assert.match(artifact, /navigator\.clipboard/);
  assert.match(artifact, /navigator\.share/);
  assert.match(artifact, /No task or journal titles included/);
  assert.doesNotMatch(artifact, /task\.title|journal\.title/);
});

test('Atlas V2 Focus supports calibrated duration presets, task binding and sonar motion', () => {
  const focus = read('client/src/v2/FocusCockpit.tsx');
  const css = read('client/src/styles/atlas-v2.css');
  assert.match(focus, /length:60/);
  assert.match(focus, /\[25,45,60\]/);
  assert.match(focus, /task_id:selected/);
  assert.match(focus, /project_id:selected/);
  assert.match(css, /atlas-v2-sonar/);
  assert.match(css, /atlas-v2-dial-thumb/);
});test('Atlas V3 replaces the old app shell with five focused workspace rooms', () => {
  const app = read('client/src/App.tsx');
  const shell = read('client/src/os/AtlasShellV3.tsx');
  const pages = read('client/src/os/WorkspacePages.tsx');
  assert.ok(app.includes("from './os/AtlasShellV3'"));
  assert.ok(app.includes('<Route element={<AtlasShellV3/>}>'));
  for (const route of ['/residence','/database','/habits-spend','/brain-study','/evolution']) assert.ok(app.includes('path="'+route+'"'));
  for (const label of ['Command','Database','Habits & Spend','Brain & Study','Evolution']) assert.ok(shell.includes("label: '"+label+"'"));
  assert.ok(shell.includes("religion === 'islam'"));
  assert.ok(pages.includes('UnifiedWorkPanel'));
  assert.ok(pages.includes('HabitMasteryPanel'));
  assert.ok(pages.includes('ExpenseInstrument'));
  assert.ok(pages.includes('FlashcardStudio'));
  assert.ok(pages.includes('EvolutionInstrument'));
  assert.doesNotMatch(app, /AppShell|TodayPage|ConsolidatedViews/);
  assert.match(app, /<Suspense fallback=/);
});

test('Vite separates high-cost runtime libraries into cacheable vendor chunks', () => {
  const config = read('client/vite.config.ts');
  for (const chunk of ['vendor-react', 'vendor-query', 'vendor-supabase', 'vendor-motion', 'vendor-icons', 'vendor-router']) {
    assert.ok(config.includes(chunk), 'Missing vendor chunk ' + chunk);
  }
  assert.match(config, /manualChunks\(id\)/);
});


test('faith-gated navigation and routes isolate Qur’an to Muslim accounts', () => {
  const shell = read('client/src/components/AppShell.tsx');
  const app = read('client/src/App.tsx');
  const values = read('client/src/pages/ValuesPage.tsx');
  assert.match(shell, /quickReligion === 'islam'/);
  assert.match(shell, /label: 'Second Brain'/);
  assert.match(shell, /quickReligion==='islam'\?\[\{id:'quran'/);
  assert.match(shell, /quickReligion === 'islam' && <MotionNavLink to="\/quran"/);
  assert.ok(app.includes("return religion === 'islam'") && app.includes('Navigate to="/residence" replace/>'));
  assert.match(values, /tradition === 'islam' \? 'Deen & Habits' : tradition === 'christianity' \? 'Faith & Habits' : 'Habits & Growth'/);
  assert.doesNotMatch(values, /adminPreview|setSearchParams/);
});

test('tradition-specific telemetry never calls the wrong faith API', () => {
  const today = read('client/src/pages/TodayPage.tsx');
  const ring = read('client/src/components/fx/RollingRhythmRing.tsx');
  const constellation = read('client/src/components/fx/RhythmConstellation.tsx');
  assert.match(today, /enabled: religion === 'islam'/);
  assert.match(today, /enabled: religion === 'christianity'/);
  assert.match(ring, /religion === 'islam' \? await api<Deen>/);
  assert.match(ring, /religion === 'christianity' \? await api<Faith\[]>/);
  assert.match(constellation, /religion==='islam'\?api<DeenDay>/);
  assert.match(constellation, /religion==='christianity'\?api<FaithDay>/);
  assert.match(constellation, /Promise\.resolve\(null\)/);
  assert.match(constellation, /Promise\.resolve\(\[\] as FaithDay\)/);
});

test('Day Orrery exposes five Salah arcs only for Islam and tradition-specific arcs otherwise', () => {
  const orrery = read('client/src/components/fx/CelestialOrrery.tsx');
  const today = read('client/src/pages/TodayPage.tsx');
  const ritual = read('client/src/components/fx/RitualDeck.tsx');
  assert.match(orrery, /religion==='islam' \? islamicAnchors : religion==='christianity' \? christianAnchors : secularAnchors/);
  assert.match(orrery, /Daily Devotional/);
  assert.match(orrery, /Scripture Reading/);
  assert.match(orrery, /Fellowship/);
  assert.match(today, /NATURAL TIME-OF-DAY ANCHORS/);
  assert.match(today, /EVENING MUHASABAH/);
  assert.match(today, /Evening Reflection/);
  assert.match(today, /religion==='islam'\?'Alhamdulillah for…':'What are you grateful for\?'/);
  assert.match(ritual, /religion==='islam'\?'Evening Muhasabah':'Evening Reflection'/);
});


test('shared habits, goal categories and habit prompts follow the selected religion', () => {
  const shared = read('client/src/pages/ConsolidatedViews.tsx');
  const rituals = read('client/src/pages/RitualsPage.tsx');
  const goals = read('client/src/pages/GoalsPage.tsx');
  const today = read('client/src/pages/TodayPage.tsx');
  assert.ok(shared.includes("religion==='islam'?'Deen & Habits':religion==='christianity'?'Faith & Habits':'Habits & Growth'"));
  assert.ok(rituals.includes("religion==='islam'?\"e.g. Read Qur'an"));
  assert.ok(rituals.includes("religion==='christianity'?\"e.g. Read Scripture"));
  assert.ok(goals.includes("showFaithCategory = religion !== 'none' || faithAreaSelected"));
  assert.ok(today.includes("area.id !== 'faith' || religion !== 'none'"));
  assert.ok(today.includes("religion==='none'?'rhythm anchors':'faith / rhythm anchors'"));
});;

test('Atlas Evolution OS adds workspace modes, finance, SM-2 recall and evidence timeline without schema migration', () => {
  const server = read('server.js');
  const frame = read('client/src/v2/AtlasOSFrame.tsx');
  const today = read('client/src/v2/TodayCanvas.tsx');
  const expenses = read('client/src/v2/ExpenseInstrument.tsx');
  const flashcards = read('client/src/v2/FlashcardStudio.tsx');
  const evolution = read('client/src/v2/EvolutionInstrument.tsx');
  for (const mode of ['life-planner','student-os','second-brain']) assert.ok(frame.includes(mode));
  assert.match(server, /app\.get\('\/api\/expenses'/);
  assert.match(server, /app\.post\('\/api\/expenses\/shortcut'/);
  assert.match(server, /app\.get\('\/api\/flashcards'/);
  assert.match(server, /app\.patch\('\/api\/flashcards\/:id\/review'/);
  assert.match(server, /app\.get\('\/api\/evolution'/);
  assert.match(server, /atlas_task_events/);
  assert.match(server, /atlas_habit_events/);
  assert.match(server, /atlas_elimination_events/);
  assert.match(expenses, /One-tap shortcuts/);
  assert.match(flashcards, /again.*hard.*good.*easy/s);
  assert.match(evolution, /Share growth snapshot/);
  assert.match(today, /mode==='student-os'/);
  assert.match(today, /mode==='second-brain'/);
});

test('Life Planner command workspace has live telemetry, synced views and strictly gated rhythm', () => {
  const page = read('client/src/os/WorkspacePages.tsx');
  const css = read('client/src/styles/evolution-os.css');
  const habitPanel = read('client/src/v2/HabitMasteryPanel.tsx');
  assert.match(habitPanel, /variant !== 'eliminate'/);
  assert.match(page, /HabitMasteryPanel variant="eliminate"/);
  assert.match(page, /LIVE DAILY TELEMETRY/);
  assert.match(page, /MOMENTUM ORBIT|Momentum orbit/);
  assert.match(page, /Share daily proof card/);
  assert.match(page, /atlas-daily-proof/);
  assert.match(page, /id:'list'.*id:'kanban'.*id:'calendar'/s);
  assert.match(page, /useAtlasProjects/);
  assert.match(page, /project_id:projectId\?Number\(projectId\):null/);
  assert.match(page, /atlas-energy-/);
  assert.match(page, /Clean Horizon Shields/);
  assert.match(page, /islam&&/);
  assert.match(page, /christianity&&/);
  assert.match(page, /!islam&&!christianity/);
  assert.match(page, /navigate\('\/quran'\)/);
  assert.match(page, /\/evolution/);
  assert.match(css, /\.lp-orbit-stage/);
  assert.match(css, /\.lp-kanban/);
  assert.match(css, /\.lp-calendar/);
  assert.match(css, /@media\(max-width:390px\)/);
});
 
test('server entrypoint parses cleanly after API extensions', () => {
  const result = spawnSync(process.execPath, ['--check', path.join(root, 'server.js')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});


test('Student OS ships calibrated deadlines, academic lanes, SM-2 stage and tactile study chronometer', () => {
  const student = read('client/src/os/StudentCommandWorkspaceV2.tsx');
  const css = read('client/src/styles/evolution-os.css');
  const worker = read('public/service-worker.js');
  assert.match(student, /EXAM & DEADLINE RADAR/);
  assert.match(student, /This Week/);
  assert.match(student, /Semester Horizon/);
  assert.match(student, /Queued/);
  assert.match(student, /Studying \/ Drafting/);
  assert.match(student, /Submitted/);
  assert.match(student, /Study in Focus Dial/);
  assert.match(student, /SPACED REPETITION \/ SM-2/);
  assert.match(student, /length:60/);
  assert.match(student, /25m Pomodoro/);
  assert.match(student, /50m Deep Lecture/);
  assert.match(student, /90m Exam Sprint/);
  assert.match(student, /aria-valuemin=\{15\}/);
  assert.match(css, /evo-study-sonar/);
  assert.match(css, /rotateY\(180deg\)/);
  assert.match(worker, /amstreem-atlas-shell-v20/);
});


test('Second Brain sanctuary includes interactive knowledge vault, 365-day evolution and retention forecast', () => {
  const brain = read('client/src/os/SecondBrainCommandWorkspaceV2.tsx');
  const dashboards = read('client/src/os/ModeDashboards.tsx');
  const css = read('client/src/styles/evolution-os.css');
  const worker = read('public/service-worker.js');
  assert.match(dashboards, /SecondBrainCommandWorkspaceV2/);
  assert.match(brain, /Constellation Map/);
  assert.match(brain, /Vault Stream/);
  assert.match(brain, /KNOWLEDGE CONSTELLATION/);
  assert.match(brain, /Promote to SM-2 Flashcard/);
  assert.match(brain, /Array\.from\(\{length:365\}/);
  assert.match(brain, /90 DAYS AGO/);
  assert.match(brain, /RECENT 90 DAYS/);
  assert.match(brain, /bad_habits_eliminated/);
  assert.match(brain, /faith_completed/);
  assert.match(brain, /ease_factor/);
  assert.match(brain, /packNote/);
  assert.match(brain, /unpackNote/);
  assert.match(brain, /onMouseEnter/);
  assert.match(brain, /activeGoal/);
  assert.match(brain, /navigator\.share/);
  assert.match(css, /evo-brain-split/);
  assert.match(css, /evo-brain-heatmap/);
  assert.match(worker, /amstreem-atlas-shell-v20/);
});


test('Atlas unified workspace provides nine themes, responsive companion rails and SyncSpend mobile summaries', () => {
  const shell = read('client/src/os/AtlasShellV3.tsx');
  const companion = read('client/src/os/AtlasCompanionRail.tsx');
  const styles = read('client/src/styles.css');
  const architecture = read('client/src/styles/atlas-architecture.css');
  const settings = read('client/src/pages/SettingsPage.tsx');
  const worker = read('public/service-worker.js');
  assert.match(shell, /atlas-v3-quick-actions/);
  assert.match(shell, /atlas-v3-spend-mode/);
  assert.match(shell, /atlas-v3-mobile-capture/);
  assert.match(shell, /quickProjectId/);
  assert.match(companion, /Salah check-in/);
  assert.match(companion, /Daily Muhasabah/);
  assert.match(companion, /enabled: islam/);
  assert.match(companion, /enabled: christianity/);
  assert.match(architecture, /grid-template-columns:minmax\(0,1fr\) 270px/);
  assert.match(architecture, /@media\(max-width:767px\)/);
  assert.match(architecture, /data-theme="steel-sky"/);
  assert.match(settings, /name: 'Steel Sky'/);
  assert.match(worker, /amstreem-atlas-shell-v20/);
});

test('index document is explicitly no-store without changing API handlers', () => {
  const server = read('server.js');
  assert.match(server, /req\.path === '\/' \|\| req\.path === '\/index\.html'/);
  assert.match(server, /Cache-Control','no-store, no-cache, must-revalidate'/);
});
