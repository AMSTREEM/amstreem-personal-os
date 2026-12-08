import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Actions retains the production FocusWorkspace and task capture workflow',()=>{
 const app=read('client/src/App.tsx'),focus=read('client/src/components/FocusWorkspace.tsx'),shell=read('client/src/components/AppShell.tsx');
 assert.ok(app.includes('path="/actions" element={<SuspendedPage><FocusWorkspace /></SuspendedPage>}'));
 for(const token of ['useFocusTimer','updateFocusTimer','session_key','function pause(','function reset('])assert.ok(focus.includes(token),token);
 assert.ok(shell.includes("to: '/actions'"));
});

test('Calendar uses the established production calendar page',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/CalendarPage.tsx');
 assert.ok(app.includes('path="/calendar" element={<SuspendedPage><CalendarPage /></SuspendedPage>}'));
 assert.ok(page.includes('calendar'));
});

test('Focus route keeps the production timer/session engine without experimental wrappers',()=>{
 const app=read('client/src/App.tsx'),focus=read('client/src/components/FocusWorkspace.tsx'),shell=read('client/src/components/AppShell.tsx');
 assert.ok(app.includes('path="/focus" element={<SuspendedPage><FocusWorkspace /></SuspendedPage>}'));
 for(const token of ["api<Session>('/sessions'","session_key","useFocusTimer","updateFocusTimer","playAtlasFeedback('complete')"])assert.ok(focus.includes(token),token);
 assert.ok(shell.includes("to: '/focus'"));
 assert.doesNotMatch(app,/atlas-v2 a-focus-room/);
});

test('Life-system additions remain separate from the protected Qur’an reader',()=>{
 const app=read('client/src/App.tsx'),page=read('client/src/pages/BlueprintPage.tsx'),calendar=read('client/src/pages/CalendarPage.tsx');
 assert.ok(app.includes('path="/quran" element={<SuspendedPage><QuranPage /></SuspendedPage>}'));
 assert.ok(app.includes('path="/blueprint"'));
 assert.ok(page.includes('LifeConstellation'));
 assert.doesNotMatch(calendar,/QuranMushafReader|quranSurah/);
});
