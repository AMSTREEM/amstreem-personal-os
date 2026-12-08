import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Actions route uses the redesigned execution queue and preserves the focus engine',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/ExecutionV2Page.tsx'),focus=read('client/src/components/FocusWorkspace.tsx');
 assert.ok(app.includes('path="/actions" element={<SuspendedPage><ExecutionV2Page /></SuspendedPage>}'));
 for(const token of ["api<Task[]>('/tasks')","json('POST'","json('PATCH'","project_title","goal_title"])assert.ok(page.includes(token),token);
 for(const token of ['useFocusTimer','updateFocusTimer','session_key','function pause(','function reset('])assert.ok(focus.includes(token),token);
});

test('Calendar route uses the redesigned month and event workspace',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/CalendarV2Page.tsx');
 assert.ok(app.includes('path="/calendar" element={<SuspendedPage><CalendarV2Page /></SuspendedPage>}'));
 for(const token of ['/calendar?month=','/calendar/events','start_at','project'])assert.ok(page.includes(token),token);
});

test('Focus route retains the timer/session engine inside Atlas v2 room styling',()=>{
 const app=read('client/src/App.tsx'),focus=read('client/src/components/FocusWorkspace.tsx'),css=read('client/src/pages/execution-v2.css');
 assert.ok(app.includes('a-focus-room"><FocusWorkspace /></div>'));
 for(const token of ["api<Session>('/sessions'","session_key","useFocusTimer","updateFocusTimer","playAtlasFeedback('complete')"])assert.ok(focus.includes(token),token);
 assert.ok(css.includes('.atlas-v2 .a-focus-room'));
});

test('Execution and calendar redesign stay outside the protected Qur’an implementation',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/ExecutionV2Page.tsx'),calendar=read('client/src/pages/CalendarV2Page.tsx');
 assert.ok(app.includes('path="/quran" element={<AppShell />}>'));
 for(const source of [page,calendar])assert.doesNotMatch(source,/QuranMushafReader|quranSurah/);
});
