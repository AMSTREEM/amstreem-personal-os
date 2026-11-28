import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const server = spawn('npm', ['run', 'dev:frontend', '--', '--strictPort', '--port', '4173'], { stdio: 'inherit', shell: process.platform === 'win32' });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { const response = await fetch('http://127.0.0.1:4173/dev/gallery'); if (response.ok) { ready = true; break; } } catch {}
    await delay(1000);
  }
  if (!ready) throw new Error('Vite dev server did not become ready');
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', error => console.error('Browser page error:', error.stack || error.message));
  page.on('console', message => { if (message.type() === 'error') console.error('Browser console error:', message.text()); });
  await page.goto('http://127.0.0.1:4173/dev/gallery', { waitUntil: 'networkidle' });
  try {
    await page.locator('.atlas-gallery').waitFor({ timeout: 10000 });
  } catch {
    console.error('Gallery route diagnostics:', { url: page.url(), title: await page.title(), body: (await page.locator('body').innerText()).slice(0, 4000) });
    throw new Error('Design gallery did not mount in the Vite browser audit');
  }
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const audit = await page.evaluate(async () => window.axe.run(document.querySelector('.atlas-gallery')));
  if (audit.violations.length) {
    for (const violation of audit.violations) { console.error(`axe ${violation.id}: ${violation.nodes.length} nodes — ${violation.help}`); for (const node of violation.nodes) console.error(JSON.stringify({ target: node.target, html: node.html, failureSummary: node.failureSummary })); }
    throw new Error(`axe found ${audit.violations.length} accessibility violations`);
  }
  const preference = page.locator('#ag-motion-preference');
  await preference.selectOption('reduced');
  if (await page.locator('html').getAttribute('data-motion') !== 'reduced') throw new Error('Reduced-motion preference did not update the document');
  if (await page.evaluate(() => localStorage.getItem('atlas-motion-preference')) !== 'reduced') throw new Error('Reduced-motion preference was not persisted');
  await preference.selectOption('full');
  if (await page.locator('html').getAttribute('data-motion') !== 'full') throw new Error('Full-motion preference did not update the document');
  await preference.selectOption('system');
  if (await page.locator('html').getAttribute('data-motion') !== 'system') throw new Error('System-motion preference did not update the document');

  const perfPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await perfPage.goto('http://127.0.0.1:4173/dev/lattice-perf', { waitUntil: 'networkidle' });
  await perfPage.waitForFunction(() => document.querySelector('[data-testid="lattice-perf-result"]')?.getAttribute('data-complete') === 'true', { timeout: 45000 });
  const fps = Number(await perfPage.locator('[data-testid="lattice-perf-result"]').getAttribute('data-fps'));
  if (!Number.isFinite(fps) || fps < 50) throw new Error(`Lattice 1,500-node pan/zoom benchmark failed: ${fps} FPS (required >50)`);
  console.log(`Design gallery browser audit passed: axe 0 violations; motion controls passed; Lattice 1,500-node pan/zoom measured ${fps.toFixed(1)} FPS.`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
