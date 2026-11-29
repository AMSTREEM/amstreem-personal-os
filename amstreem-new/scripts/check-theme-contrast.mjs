import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/design/tokens.css', import.meta.url), 'utf8');
const blocks = [...source.matchAll(/([^{}]+)\\{([^{}]*)\\}/g)];
const base = {};
const themes = {};
for (const [, selector, body] of blocks) {
  const values = {};
  for (const match of body.matchAll(/--([\\w-]+):\\s*(#[0-9a-f]{6})/gi)) values[match[1]] = match[2];
  const theme = selector.match(/\\[data-theme="([^"]+)"\\]/)?.[1];
  if (selector.trim().startsWith(':root') || theme === 'aurum') Object.assign(base, values);
  if (theme) themes[theme] = { ...base, ...values };
}
const linear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
const luminance = hex => rgb(hex).map(linear).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const lab = hex => {
  const [r, g, b] = rgb(hex).map(linear);
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = value => value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};
const deltaE = (a, b) => { const x = lab(a), y = lab(b); return Math.sqrt(x.reduce((sum, value, index) => sum + (value - y[index]) ** 2, 0)); };
const failures = [];
const required = ['aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender','auto'];
for (const theme of required) if (!themes[theme]) failures.push(theme + ': missing theme token block');
for (const [name, values] of Object.entries(themes)) {
  for (const text of ['tx-0','tx-1','tx-2']) for (const surface of ['bg-1','bg-2']) {
    if (!values[text] || !values[surface] || contrast(values[text], values[surface]) < 4.5) failures.push(name + ': ' + text + ' fails 4.5:1 on ' + surface);
  }
  const colors = ['accent-500','observed','suspected','recommended','danger'];
  for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) {
    if (!values[colors[i]] || !values[colors[j]] || deltaE(values[colors[i]], values[colors[j]]) < 20) failures.push(name + ': ' + colors[i] + ' and ' + colors[j] + ' are not distinct enough');
  }
}
if (failures.length) {
  console.error('Theme token guard failed:\\n- ' + failures.join('\\n- '));
  process.exitCode = 1;
} else {
  console.log('Theme token guard passed: 11 theme modes; text contrast >= 4.5:1; semantic colour ΔE >= 20.');
}
