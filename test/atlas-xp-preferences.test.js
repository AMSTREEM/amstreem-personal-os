'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('XP preferences are saved by Settings and enforced by the database projection trigger', () => {
 const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
 const settings=fs.readFileSync(path.join(root,'client/src/pages/SettingsPage.tsx'),'utf8');
 const migration=fs.readFileSync(path.join(root,'supabase/migrations/20261128043921_atlas_stage4_xp_module_preferences.sql'),'utf8');
 const goalMigration=fs.readFileSync(path.join(root,'supabase/migrations/20261128044249_atlas_stage4_goal_xp.sql'),'utf8');
 assert.match(server,/xp_enabled_modules/);
 assert.match(server,/xpModules=\['actions','goals','habits','learning','growth','residence'\]/);
 assert.match(migration,/v_xp_modules/);
 assert.match(settings,/xp_enabled_modules: xpEnabledModules/);
 assert.match(settings,/id: 'goals', name: 'Goals'/);
 assert.match(migration,/personal_os_workspaces/);
 assert.match(migration,/xp_enabled_modules/);
 assert.match(migration,/not \(v_xp_modules \? new\.module\)/);
 assert.match(goalMigration,/v_category := 'goals'; v_points := 25; v_cap := 100/);
 assert.match(goalMigration,/v_category := 'goals'; v_points := 10; v_cap := 100/);
 assert.doesNotMatch(server,/awardXp\('goal:/);
});

test('Habits use a rhythm waveform and expose no streak controls or counters', () => {
 const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
 const settings=fs.readFileSync(path.join(root,'client/src/pages/SettingsPage.tsx'),'utf8');
 const rituals=fs.readFileSync(path.join(root,'client/src/pages/RitualsPage.tsx'),'utf8');
 const page=fs.readFileSync(path.join(root,'client/src/modules/habits/HabitsInsightsPage.tsx'),'utf8');
 const habitsApi=server.slice(server.indexOf("app.get('/api/habits'"),server.indexOf("app.post('/api/habits/:id/toggle'"));
 assert.doesNotMatch(habitsApi,/streak/i);
 assert.doesNotMatch(settings,/streak/i);
 assert.doesNotMatch(rituals,/streak/i);
 assert.doesNotMatch(page,/streak/i);
 assert.match(page,/a\*\.94/);
 assert.match(server,/app\.get\('\/api\/insights\/rhythm'/);
});
