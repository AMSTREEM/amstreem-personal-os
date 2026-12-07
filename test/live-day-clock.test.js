import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Residence includes a live local clock and day-progress dial', async () => {
  const [page, component, css] = await Promise.all([
    readFile(new URL('../client/src/pages/ResidenceV2Page.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/components/LiveDayClock.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../client/src/components/live-day-clock.css', import.meta.url), 'utf8')
  ]);
  assert.match(page, /import \{ LiveDayClock \} from '\.\.\/components\/LiveDayClock'/);
  assert.match(page, /<LiveDayClock \/>/);
  assert.match(component, /TIME_ZONE = 'Africa\/Lagos'/);
  assert.match(component, /setInterval\(\(\) => setNow\(new Date\(\)\), 30_000\)/);
  assert.match(component, /return \(\) => window\.clearInterval\(interval\)/);
  assert.match(component, /dayNumber/);
  assert.match(component, /strokeDashoffset=\{circumference \* \(1 - dayProgress\)\}/);
  assert.match(component, /aria-label="Local time and day progress"/);
  assert.match(css, /\.atlas-v2 \.a-live-day-clock/);
  assert.match(css, /prefers-reduced-motion/);
});
