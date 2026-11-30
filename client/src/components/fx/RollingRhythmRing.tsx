import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { OdometerNumber } from './OdometerNumber';

type Habit = { done: number };
type Deen = { prayers?: { completed: number }[] };
type Faith = { completed: number };
function dayKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function RollingRhythmRing({ religion = 'none' }: { religion?: string }) {
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() - (6 - index)); return dayKey(date);
  }), []);
  const history = useQuery({
    queryKey: ['rolling-rhythm-seven', dates[0], dates[6], religion],
    staleTime: 120000,
    queryFn: async () => Promise.all(dates.map(async date => {
      const habits = await api<Habit[]>('/habits?date=' + date).catch(() => []);
      const deen = religion === 'islam' ? await api<Deen>('/deen/summary?date=' + date).catch(() => null) : null;
      const faith = religion === 'christianity' ? await api<Faith[]>('/faith?date=' + date).catch(() => []) : [];
      const practiceCount = religion === 'islam' ? (deen?.prayers?.filter(item => !!item.completed).length || 0) : religion === 'christianity' ? faith.filter(item => !!item.completed).length : 0;
      return { date, count: habits.filter(item => !!item.done).length + practiceCount };
    }))
  });
  const activeDays = history.data?.filter(day => day.count > 0).length || 0;
  const yesterdayActive = !!history.data?.[5]?.count;
  const circumference = 2 * Math.PI * 28;
  const offset = circumference * (1 - activeDays / 7);
  return <section className="atlas-rolling-rhythm" aria-label="Your seven-day rhythm">
    <div className="atlas-rolling-rhythm__ring" role="img" aria-label={activeDays + ' active days in the last seven days'}>
      <svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="28" fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="6"/><circle cx="36" cy="36" r="28" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 36 36)"/>{(history.data||[]).map((day,index)=>{const angle=index/7*Math.PI*2-Math.PI/2;return <circle key={day.date} cx={36+Math.cos(angle)*28} cy={36+Math.sin(angle)*28} r="2.8" fill={day.count?'var(--accent-strong)':'var(--surface-raised)'} stroke="var(--surface)" strokeWidth="1"/>;})}</svg>
      <span><OdometerNumber value={activeDays}/><small>/7</small></span>
    </div>
    <div className="atlas-rolling-rhythm__matrix" aria-label="Seven day activity detail">{(history.data||dates.map(date=>({date,count:0}))).map((day,index)=><span key={day.date} className={day.count?'is-active':''} title={day.date+': '+day.count+' check-ins'}><i/><small>{new Intl.DateTimeFormat('en',{weekday:'narrow',timeZone:'UTC'}).format(new Date(day.date+'T12:00:00Z'))}</small></span>)}</div>
    <div className="atlas-rolling-rhythm__copy"><span className="eyebrow">7-DAY ROLLING RHYTHM</span><b>{history.isLoading ? 'Finding your rhythm…' : yesterdayActive ? 'Keep going, one day at a time.' : 'A fresh start is always available.'}</b><p>{activeDays} active day{activeDays === 1 ? '' : 's'} in the last seven. Missed days do not erase the progress you made.</p><small>{yesterdayActive ? 'CONTINUE' : 'FRESH START'} · No streak to lose.</small></div>
  </section>;
}
