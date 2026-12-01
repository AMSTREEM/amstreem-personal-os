import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, NotebookPen, Pause, Play, RotateCcw } from 'lucide-react';
import { api, json } from '../lib/api';
import { todayKey, useAtlasHabits, useAtlasSettings, type AtlasHabit } from '../v2/atlasData';

type Prayer = { prayer: string; completed: number | boolean };
type FaithItem = { activity: string; completed: number | boolean };
const dayKey = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

export function AtlasCompanionRail() {
  const client = useQueryClient();
  const date = todayKey();
  const settings = useAtlasSettings();
  const habits = useAtlasHabits();
  const religion = (settings.data?.religion || settings.data?.faith_tradition || 'none').toLowerCase();
  const islam = religion === 'islam';
  const christianity = religion === 'christianity';
  const deen = useQuery({ queryKey: ['deen', date], queryFn: () => api<{ prayers: Prayer[] }>('/deen/summary?date=' + date), enabled: islam });
  const faith = useQuery({ queryKey: ['faith', date], queryFn: () => api<FaithItem[]>('/faith?date=' + date), enabled: christianity });
  const [month, setMonth] = useState(() => new Date());
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [journal, setJournal] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const key = 'atlas-companion-journal-' + date;
    try { setJournal(localStorage.getItem(key) || ''); } catch { setJournal(''); }
  }, [date]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds(value => {
      if (value <= 1) { setRunning(false); return 0; }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  const toggleHabit = useMutation({
    mutationFn: (habit: AtlasHabit) => api('/habits/' + habit.id + '/toggle', json('POST', { date })),
    onSuccess: () => client.invalidateQueries({ queryKey: ['habits'] })
  });
  const togglePrayer = useMutation({
    mutationFn: (item: Prayer) => api('/deen/prayer', json('PATCH', { date, prayer: item.prayer, completed: !item.completed })),
    onSuccess: () => client.invalidateQueries({ queryKey: ['deen', date] })
  });
  const toggleFaith = useMutation({
    mutationFn: (item: FaithItem) => api('/faith', json('PATCH', { date, activity: item.activity, completed: !item.completed })),
    onSuccess: () => client.invalidateQueries({ queryKey: ['faith', date] })
  });
  const monthDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }, [month]);
  const today = Number(date.slice(-2));
  const habitsToday = (habits.data || []).filter(h => !h.is_bad && h.kind !== 'eliminate' && h.habit_type !== 'bad' && h.type !== 'bad').slice(0, 5);
  const rhythm: (Prayer | FaithItem)[] = islam ? (deen.data?.prayers || []) : christianity ? (faith.data || []) : [];
  const saveJournal = () => {
    try { localStorage.setItem('atlas-companion-journal-' + date, journal); setSaved(true); window.setTimeout(() => setSaved(false), 1400); } catch { setSaved(false); }
  };
  const clock = String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  return <aside className="atlas-companion-rail" aria-label="Daily companion">
    <section className="atlas-companion-card atlas-mini-calendar">
      <header><b>Calendar</b><div><button aria-label="Previous month" onClick={() => setMonth(v => new Date(v.getFullYear(), v.getMonth() - 1, 1))}><ChevronLeft size={14}/></button><button aria-label="Next month" onClick={() => setMonth(v => new Date(v.getFullYear(), v.getMonth() + 1, 1))}><ChevronRight size={14}/></button></div></header>
      <strong>{new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(month)}</strong>
      <div className="atlas-mini-week">{['M','T','W','T','F','S','S'].map((v,i)=><span key={i}>{v}</span>)}</div>
      <div className="atlas-mini-days">{monthDays.map((v,i)=><span key={i} className={v === today && month.getMonth() === new Date(date + 'T12:00:00').getMonth() ? 'is-today' : ''}>{v || ''}</span>)}</div>
    </section>
    <section className="atlas-companion-card">
      <header><b>Daily habits</b><span>{habitsToday.filter(h => !!(h.completed || h.done)).length}/{habitsToday.length}</span></header>
      <div className="atlas-companion-checklist">{habitsToday.map(h => <button key={h.id} onClick={() => toggleHabit.mutate(h)}><i className={(h.completed || h.done) ? 'is-done' : ''}>{(h.completed || h.done) ? <Check size={11}/> : null}</i><span>{h.title || h.name}</span></button>)}{!habitsToday.length && <small>Add habits to see today's checklist.</small>}</div>
    </section>
    {(islam || christianity) && <section className="atlas-companion-card atlas-faith-checkin">
      <header><b>{islam ? 'Salah check-in' : 'Faith check-in'}</b>{islam && <BookOpen size={14}/>}</header>
      <div className="atlas-companion-checklist">{rhythm.slice(0, 5).map((item, i) => {
        const label = islam ? (item as Prayer).prayer : (item as FaithItem).activity;
        const done = !!item.completed;
        return <button key={label || i} onClick={() => islam ? togglePrayer.mutate(item as Prayer) : toggleFaith.mutate(item as FaithItem)}><i className={done ? 'is-done' : ''}>{done ? <Check size={11}/> : null}</i><span>{label}</span></button>;
      })}{!rhythm.length && <small>Today's check-in will appear here.</small>}</div>
      {islam && <Link to="/quran" className="atlas-companion-quran"><BookOpen size={14}/> Open Qur’an Mushaf <span>↗</span></Link>}
    </section>}
    <section className="atlas-companion-card atlas-pomodoro">
      <header><b>Focus timer</b><Clock3 size={14}/></header>
      <strong>{clock}</strong><small>25-minute focus session</small>
      <div><button onClick={() => setRunning(v => !v)}>{running ? <Pause size={13}/> : <Play size={13}/>} {running ? 'Pause' : 'Start'}</button><button onClick={() => { setRunning(false); setSeconds(25 * 60); }} aria-label="Reset timer"><RotateCcw size={13}/></button></div>
    </section>
    <section className="atlas-companion-card atlas-daily-journal">
      <header><b>{islam ? 'Daily Muhasabah' : 'Daily journal'}</b><NotebookPen size={14}/></header>
      <textarea value={journal} onChange={e => setJournal(e.target.value)} rows={4} placeholder={islam ? 'What are you grateful for today?' : 'A thought worth keeping…'}/>
      <button onClick={saveJournal}>{saved ? 'Saved' : 'Save reflection'}</button>
    </section>
  </aside>;
}
