const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('Epistemic Ink defines all five materials and provenance metadata', () => {
  const source = fs.readFileSync(path.join(root, 'client/src/design/Ink.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'client/src/design/ink.css'), 'utf8');
  for (const state of ['confirmed','known','observed','suspected','recommended']) {
    assert.ok(source.includes(state), 'Missing Ink state: ' + state);
    assert.ok(styles.includes('.am-ink--' + state), 'Missing material style: ' + state);
  }
  for (const field of ['source','recordedAt','confidence']) assert.ok(source.includes(field));
  assert.match(source, /am-ink-provenance__mono/);
});

test('suspected Ink confirms with a 240ms wipe and rejection dissolves', () => {
  const source = fs.readFileSync(path.join(root, 'client/src/design/Ink.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'client/src/design/ink.css'), 'utf8');
  assert.match(source, /duration: reduced \\? 0 : 0\.24/);
  assert.match(source, /animation === 'confirming'/);
  assert.match(source, /animation === 'rejecting'/);
  assert.match(source, /onReject \|\| onForget/);
  assert.match(styles, /am-ink-shimmer/);
});

test('gallery renders all five provenance-enabled Ink states', () => {
  const gallery = fs.readFileSync(path.join(root, 'client/src/design/DesignGallery.tsx'), 'utf8');
  assert.match(gallery, /inkStates\.map/);
  assert.match(gallery, /recordedAt=/);
  assert.match(gallery, /confidence=/);
  assert.match(gallery, /onConfirm=/);
  assert.match(gallery, /onReject=/);
});

test('raw AI rendering lint is wired into package scripts', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['lint:ink'], 'node scripts/lint-ink.mjs');
  assert.match(pkg.scripts.test, /node --test/);
});
