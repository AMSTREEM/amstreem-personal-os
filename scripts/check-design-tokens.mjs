import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('client/src');
const allowed = new Set(['design/tokens.css', 'design/tokens/base.css']);
// Frozen by project rules; preserve the protected reader unchanged.
const protectedPaths = new Set(['components/QuranMushafReader.tsx']);
const extensions = new Set(['.css', '.scss', '.ts', '.tsx', '.js', '.jsx', '.svg']);
const failures = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(absolute);
    else if (extensions.has(path.extname(entry.name))) {
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      if (allowed.has(relative) || relative.startsWith('design/tokens/themes/') && relative.endsWith('.css') || protectedPaths.has(relative)) continue;
      const source = await readFile(absolute, 'utf8');
      source.split(/\r?\n/).forEach((line, index) => {
        if (/#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b/i.test(line)) failures.push(`${relative}:${index + 1}: ${line.trim()}`);
      });
    }
  }
}
await walk(root);
if (failures.length) {
  console.error('Raw hex colours must live in design token files:\n' + failures.join('\n'));
  process.exitCode = 1;
} else console.log('Design token audit passed: no raw hex colours outside token files.');
