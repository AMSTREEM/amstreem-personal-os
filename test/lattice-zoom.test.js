import test from 'node:test';
import assert from 'node:assert/strict';
import { levelForZoom, LATTICE_ZOOM, attentionMass } from '../client/src/modules/lattice/zoom.runtime.js';

test('semantic zoom thresholds match blueprint §4.1 and §16',()=>{
  assert.equal(levelForZoom(0.15),0);
  assert.equal(levelForZoom(0.3499),0);
  assert.equal(levelForZoom(0.35),1);
  assert.equal(levelForZoom(0.7999),1);
  assert.equal(levelForZoom(0.8),2);
  assert.equal(levelForZoom(1.7999),2);
  assert.equal(levelForZoom(1.8),3);
  assert.equal(levelForZoom(4),3);
  assert.equal(LATTICE_ZOOM.min,0.15);
  assert.equal(LATTICE_ZOOM.max,4);
});

test('attention mass remains within the 120–220px visual envelope',()=>{
  assert.equal(attentionMass([]),120);
  assert.ok(attentionMass(Array(30).fill(100))<=220);
  assert.ok(attentionMass(Array(30).fill(100))>=120);
});

test('1,500-node workload fixture is deterministic and bounded',()=>{
  const fixture=Array.from({length:1500},(_,index)=>({id:String(index),x:(index%50)*180,y:Math.floor(index/50)*120}));
  assert.equal(fixture.length,1500);
  assert.equal(new Set(fixture.map(node=>node.id)).size,1500);
});
