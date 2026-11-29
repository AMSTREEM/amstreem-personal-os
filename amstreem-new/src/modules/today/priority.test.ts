import {describe,expect,it} from 'vitest';
import {priorityScore,rankTodayItems} from './priority';
const now=new Date('2026-11-29T12:00:00');
describe('priorityScore',()=>{
 it('raises score for overdue work',()=>{expect(priorityScore({dueDate:'2026-11-28',priority:'normal',now})).toBeGreaterThan(priorityScore({dueDate:'2026-12-20',priority:'normal',now}));});
 it('raises score for high priority',()=>{expect(priorityScore({dueDate:null,priority:'high',now})).toBeGreaterThan(priorityScore({dueDate:null,priority:'low',now}));});
 it('includes goal weight and neglect',()=>{expect(priorityScore({dueDate:null,priority:'normal',goalWeight:1,neglectDays:30,now})).toBeGreaterThan(priorityScore({dueDate:null,priority:'normal',goalWeight:0,neglectDays:0,now}));});
 it('clamps to 0–100',()=>{expect(priorityScore({dueDate:'2026-11-01',priority:'high',goalWeight:1,neglectDays:100,energyFit:1,now})).toBeLessThanOrEqual(100);});
});

it('reorders the well immediately when a deadline changes', () => {
 const now=new Date('2026-11-29T09:00:00Z');
 const items=[
  {id:'later',due_date:'2026-12-06',priority:'normal' as const,parent_id:'goal',created_at:'2026-11-20T00:00:00Z'},
  {id:'soon',due_date:'2026-11-30',priority:'normal' as const,parent_id:'goal',created_at:'2026-11-20T00:00:00Z'},
 ];
 expect(rankTodayItems(items,now)[0].id).toBe('soon');
 const moved=items.map(item=>item.id==='later'?{...item,due_date:'2026-11-29'}:item);
 const start=performance.now();
 expect(rankTodayItems(moved,now)[0].id).toBe('later');
 expect(performance.now()-start).toBeLessThan(300);
});
