import {describe,expect,it} from 'vitest';
import {buildRhythmAmplitude,hasSevenDaysOfHabitData} from './rhythm';
const day=(planned:number,done:number)=>({key:'day',label:'M',planned,done});
describe('habit rhythm amplitude',()=>{
 it('falls slightly on a missed planned day without resetting',()=>{const p=buildRhythmAmplitude([day(1,1),day(1,0)]);expect(p[1].amplitude).toBeLessThan(p[0].amplitude);expect(p[1].amplitude).toBeGreaterThan(0);});
 it('does not reset after multiple misses',()=>{const p=buildRhythmAmplitude([day(1,1),day(1,0),day(1,0),day(1,0)]);expect(p[3].amplitude).toBeGreaterThanOrEqual(.12);expect(p[3].amplitude).toBeLessThan(p[0].amplitude);});
 it('rises gradually on recorded activity',()=>{const p=buildRhythmAmplitude([day(1,0),day(1,1)]);expect(p[1].amplitude).toBeGreaterThan(p[0].amplitude);});
 it('holds amplitude on unplanned days',()=>{const p=buildRhythmAmplitude([day(1,1),day(0,0)]);expect(p[1].amplitude).toBe(p[0].amplitude);});
});

describe('seven-day Insights gate',()=>{const today=new Date('2026-11-29T12:00:00');it('waits for seven distinct recorded days',()=>{expect(hasSevenDaysOfHabitData(['2026-11-22','2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27'],today)).toBe(false);});it('unlocks after seven distinct days spanning a week',()=>{expect(hasSevenDaysOfHabitData(['2026-11-22','2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-29'],today)).toBe(true);});it('does not unlock seven entries from a short span',()=>{expect(hasSevenDaysOfHabitData(['2026-11-27','2026-11-27','2026-11-28','2026-11-28','2026-11-29','2026-11-29','2026-11-29'],today)).toBe(false);});});
