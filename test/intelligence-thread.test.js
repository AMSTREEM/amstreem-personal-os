import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBranch,getThreadPath,getBranches,listContext,makeDecisionClaim} from '../client/src/modules/intelligence/thread-model.mjs';
const node=(id,parent_id,role='user',extra={})=>({id,parent_id,role,content:id,...extra});
test('fork adds a new branch without changing the original path',()=>{
 const original=[node('q1',null),node('a1','q1','assistant'),node('q2','a1'),node('a2','q2','assistant')];
 const fork=buildBranch(original,'a1',node('q3','a1'),node('a3','q3','assistant'));
 assert.equal(fork.length,6);assert.deepEqual(getThreadPath(fork,'a2').map(n=>n.id),['q1','a1','q2','a2']);
 assert.deepEqual(getThreadPath(fork,'a3').map(n=>n.id),['q1','a1','q3','a3']);
 assert.deepEqual(getBranches(fork,'a1').map(n=>n.id),['q2','q3']);
 assert.equal(original.length,4);
});
test('forking from a missing node is refused and history cycles are detected',()=>{
 assert.throws(()=>buildBranch([], 'missing',node('q','missing'),node('a','q','assistant')));
 assert.throws(()=>getThreadPath([node('a','b'),node('b','a')],'a'),/cycle/);
});
test('context chips include every used claim once',()=>{
 const claims=[{id:'1',state:'known'},{id:'2',state:'suspected'},{id:'1',state:'known'}];
 assert.deepEqual(listContext(claims).map(x=>x.id),['1','2']);
});
test('decision claim is confirmed only through explicit user record action and has a review date',()=>{
 const claim=makeDecisionClaim('Choose option A','2027-01-15');
 assert.equal(claim.state,'confirmed');assert.equal(claim.text,'Choose option A');assert.ok(Date.parse(claim.review_after));
 assert.throws(()=>makeDecisionClaim('','2027-01-15'));
});
