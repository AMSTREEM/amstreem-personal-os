import {describe,expect,it} from 'vitest';
import {priorityScore,rankByPriority} from './priority';
const now=new Date('2026-11-29T12:00:00');
describe('priorityScore',()=>{
 it('raises score for overdue work',()=>{expect(priorityScore({dueDate:'2026-11-28',priority:'normal',now})).toBeGreaterThan(priorityScore({dueDate:'2026-12-20',priority:'normal',now}));});
 it('raises score for high priority',()=>{expect(priorityScore({dueDate:null,priority:'high',now})).toBeGreaterThan(priorityScore({dueDate:null,priority:'low',now}));});
 it('includes goal weight and neglect',()=>{expect(priorityScore({dueDate:null,priority:'normal',goalWeight:1,neglectDays:30,now})).toBeGreaterThan(priorityScore({dueDate:null,priority:'normal',goalWeight:0,neglectDays:0,now}));});
 it('uses the explicitly stated energy input',()=>{expect(priorityScore({dueDate:null,priority:'normal',energyFit:1,now})).toBeGreaterThan(priorityScore({dueDate:null,priority:'normal',energyFit:0.25,now}));});
 it('reorders work when its deadline pressure changes',()=>{const tasks=[{id:'later',dueDate:'2026-12-20'},{id:'today',dueDate:'2026-11-29'}];const ranked=rankByPriority(tasks,t=>priorityScore({dueDate:t.dueDate,priority:'normal',now}));expect(ranked.map(t=>t.id)).toEqual(['today','later']);});
 it('does not mutate the caller task list',()=>{const tasks=[{score:1},{score:2}];const ranked=rankByPriority(tasks,t=>t.score);expect(tasks[0].score).toBe(1);expect(ranked[0].score).toBe(2);});
 it('clamps to 0–100',()=>{expect(priorityScore({dueDate:'2026-11-01',priority:'high',goalWeight:1,neglectDays:100,energyFit:1,now})).toBeLessThanOrEqual(100);});
});
