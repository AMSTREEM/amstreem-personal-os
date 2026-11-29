import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/IntelligenceChat.tsx', import.meta.url), 'utf8');
const checks = [
  ['assistant response is rendered through Ink', /<Ink[^>]*\\{message\\.content\\}<\\/Ink>/s],
  ['AI claims are rendered through Ink', /<Ink state=\\{claim\\.state\\}[^>]*\\{claim\\.text\\}<\\/Ink>/s],
];
const failures = checks.filter(([, pattern]) => !pattern.test(source)).map(([name]) => name);
if (/<span>\\{claim\\.text\\}<\\/span>/.test(source)) failures.push('raw AI claim text must not bypass Ink');
if (failures.length) {
  console.error('AI Ink render guard failed:', failures.join('; '));
  process.exitCode = 1;
} else {
  console.log('AI Ink render guard passed: assistant response and claims are wrapped in Ink.');
}
