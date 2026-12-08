import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Actions uses the production FocusWorkspace while preserving task and focus APIs',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/components/FocusWorkspace.tsx');
 assert.match(app,/path="\/actions" element={<SuspendedPage><FocusWorkspace \/><\/SuspendedPage>}/);
 for(const token of ["api<Task[]>('/tasks')","json('POST'","json('PATCH'","useFocusTimer","updateFocusTimer","session_key"])assert.ok(page.includes(token),token);
 assert.match(app,/path="\/focus"/); assert.match(page,/function pause\(/); assert.match(page,/function reset\(/);
});

test('Calendar uses the production page while retaining event, month and project data contracts',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/CalendarPage.tsx');
 assert.match(app,/path="\/calendar" element={<SuspendedPage><CalendarPage \/><\/SuspendedPage>}/);
 for(const token of ["/calendar?month=","/calendar/events",'start_at','project'])assert.ok(page.includes(token),token);
});

test('Focus route retains the existing timer/session engine while receiving Atlas v2 room styling',()=>{
 const app=read('client/src/App.tsx'),focus=read('client/src/components/FocusWorkspace.tsx'),css=read('client/src/pages/execution-v2.css');
 assert.match(app,/a-focus-room"><FocusWorkspace \/>/);
 for(const token of ["api<Session>('/sessions'","session_key","useFocusTimer","updateFocusTimer","playAtlasFeedback('complete')"])assert.ok(focus.includes(token),token);
 assert.match(css,/\.atlas-v2 \.a-focus-room/);
});

test('Execution redesign stays outside the protected Qur’an implementation',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/ExecutionV2Page.tsx'),calendar=read('client/src/pages/CalendarV2Page.tsx');
 assert.match(app,/path="\/quran" element={<AppShell \/>}/);
 for(const source of [page,calendar])assert.doesNotMatch(source,/QuranMushafReader|\/api\/quran|quranSurah/);
});
