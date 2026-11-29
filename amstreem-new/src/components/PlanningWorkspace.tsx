import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, Circle, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import DailySchedule from './DailySchedule';
import StreamRiver from './StreamRiver';
import { mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from '../modules/lattice/graph';
import { createAirlockProposal } from '../lib/airlock';

type Task = LatticeItem;
type Commitment = { id: string; title: string; date: string; start_time: string; end_time: string };

const toDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
};
const dateLabel = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options).format(date);

export default function PlanningWorkspace({ onOpenPlans, userId }: { onOpenPlans: () => void; userId: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [weekOffset, setWeekOffset] = useState(0);
  const [busyId, setBusyId] = useState('');
  const [view, setView] = useState<'river' | 'grid'>('river');

  const weekStart = useMemo(() => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + weekOffset * 7);
    return date;
  }, [weekOffset]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return date;
  }), [weekStart]);
  const startKey = toDateKey(days[0]);
  const endKey = toDateKey(days[6]);
  const todayKey = toDateKey(new Date());

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const [entityResult, blockResult, routineResult] = await Promise.all([
      supabase.schema('public').from('entities_v')
        .select('id,user_id,kind,title,body,source_table,source_id,created_at,archived_at')
        .eq('user_id', userId).in('kind', ['goal', 'project', 'task']).is('archived_at', null),
      supabase.from('time_blocks')
        .select('id,title,block_date,start_time,end_time')
        .gte('block_date', startKey).lte('block_date', endKey),
      supabase.from('routine_templates')
        .select('id,title,start_time,end_time,weekdays')
        .eq('active', true),
    ]);
    const firstError = entityResult.error || blockResult.error || routineResult.error;
    if (firstError) {
      setError('Your plan could not be loaded. ' + firstError.message);
    } else {
      const mapped = mapEntitiesToLatticeItems((entityResult.data || []) as EntityViewRow[]);
      setTasks(mapped.filter((item) => item.kind === 'task'));
      const blocks = (blockResult.data || []).map((block) => ({
        id: block.id,
        title: block.title,
        date: block.block_date,
        start_time: block.start_time,
        end_time: block.end_time,
      }));
      const routines = (routineResult.data || []).flatMap((routine) =>
        days.filter((day) => (routine.weekdays || []).includes(day.getDay())).map((day) => ({
          id: 'routine-' + routine.id + '-' + toDateKey(day),
          title: routine.title,
          date: toDateKey(day),
          start_time: routine.start_time,
          end_time: routine.end_time,
        }))
      );
      setCommitments([...blocks, ...routines]);
      setError('');
    }
    setLoading(false);
  }, [userId, startKey, endKey, days]);

  useEffect(() => { void load(); }, [load]);

  const active = tasks.filter((task) => task.status === 'active');
  const completed = tasks.filter((task) => task.status === 'completed');
  const overdue = active.filter((task) => task.due_date && task.due_date < startKey);
  const unscheduled = active.filter((task) => !task.due_date);
  const datedThisWeek = tasks.filter((task) => task.due_date && task.due_date >= startKey && task.due_date <= endKey);
  const weekLabel = weekOffset === 0
    ? 'This week'
    : weekOffset === 1 ? 'Next week'
      : weekOffset === -1 ? 'Last week'
        : dateLabel(days[0], { month: 'short', day: 'numeric' }) + ' — ' + dateLabel(days[6], { month: 'short', day: 'numeric' });

  const proposeTaskChange = async (task: Task, after: Record<string, unknown>, summary: string, risk: 'low' | 'medium') => {
    if (!supabase || busyId) return;
    const table = task.source_table === 'tasks' ? 'tasks' : task.source_table === 'amstreem.life_items' ? 'life_items' : null;
    if (!table) { setError('This task source cannot be prepared for Airlock safely.'); return; }
    setBusyId(task.id);
    const next = { ...after, updated_at: new Date().toISOString() };
    try {
      await createAirlockProposal({
        userId, kind: 'update_task', table, entityId: task.source_id,
        before: task.body, after: next, diff: { summary, before: task.body, after: next }, risk,
      });
      setNotice('Change proposal sent to Airlock. Your plan will update after approval.');
      setError('');
    } catch (proposalError) {
      setError('Could not prepare this change for Airlock. ' + (proposalError instanceof Error ? proposalError.message : 'Unknown error'));
    }
    setBusyId('');
  };

  const moveTask = async (task: Task, nextDate: string, overload: boolean) => {
    await proposeTaskChange(task, { ...task.body, due_date: nextDate || null },
      'Move “' + task.title + '” to ' + nextDate + (overload ? ' to resolve a capacity conflict.' : '.'),
      overload ? 'medium' : 'low');
  };

  const toggleTask = async (task: Task) => {
    const nextStatus = task.status === 'completed' ? 'active' : 'completed';
    const after = task.source_table === 'tasks'
      ? { ...task.body, done: nextStatus === 'completed', status: nextStatus }
      : { ...task.body, status: nextStatus };
    await proposeTaskChange(task, after, (nextStatus === 'completed' ? 'Complete ' : 'Reopen ') + '“' + task.title + '”.', 'low');
  };

  const renderTask = (task: Task) => (
    <article className={'plan-task' + (task.status === 'completed' ? ' is-complete' : '')} key={task.id} data-lens-target={task.id} data-lens-parent={task.parent_id || ''} data-lens-kind="task">
      <button className="plan-task-check" onClick={() => void toggleTask(task)} disabled={busyId === task.id} aria-label={task.status === 'completed' ? 'Propose reopening task' : 'Propose completing task'}>
        {task.status === 'completed' ? <Check size={15} /> : <Circle size={16} />}
      </button>
      <div className="plan-task-main"><strong>{task.title}</strong>{task.description && <span>{task.description}</span>}</div>
      {task.priority === 'high' && <span className="plan-priority">HIGH</span>}
      <input aria-label={'Propose a date for ' + task.title} type="date" value={task.due_date || ''} disabled={busyId === task.id} onChange={(event) => void moveTask(task, event.target.value, false)} />
    </article>
  );

  return (
    <section className="planning-workspace">
      <DailySchedule userId={userId} />
      <div className="planning-heading">
        <div><span className="kicker">YOUR TIME, WITH ROOM TO BREATHE</span><h2>Make space for what matters.</h2><p>A simple weekly view of the tasks you have chosen to schedule. Changes wait for your approval in Airlock.</p></div>
        <button className="today-refresh" onClick={() => void load()} aria-label="Refresh weekly plan"><RefreshCw size={15} /></button>
      </div>
      {notice && <p className="river-notice" role="status">{notice}</p>}
      <div className="planning-summary">
        <div><strong>{active.length}</strong><span>OPEN TASKS</span></div>
        <div><strong>{datedThisWeek.filter((task) => task.status === 'active').length}</strong><span>THIS WEEK</span></div>
        <div><strong>{overdue.length}</strong><span>PAST DUE</span></div>
        <div><strong>{completed.length}</strong><span>COMPLETED</span></div>
      </div>
      <div className="planning-weekbar">
        <div><span className="kicker">WEEKLY OVERVIEW</span><h3>{weekLabel}</h3></div>
        <div className="planning-week-controls">
          <button onClick={() => setWeekOffset((value) => value - 1)} aria-label="Previous week"><ArrowLeft size={15} /></button>
          <button onClick={() => setWeekOffset(0)}>Today</button>
          <button onClick={() => setWeekOffset((value) => value + 1)} aria-label="Next week"><ArrowRight size={15} /></button>
          <div className="stream-view-toggle"><button className={view === 'river' ? 'active' : ''} onClick={() => setView('river')}>River</button><button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')}>Grid</button></div>
        </div>
      </div>
      {error && <div className="life-error" role="alert">{error}</div>}
      {loading ? <div className="life-empty">Gathering your week…</div> : (
        <>
          {view === 'river' && <StreamRiver tasks={tasks} days={days.map((date) => ({ date, key: toDateKey(date) }))} commitments={commitments} onMove={(task, date, overload) => void moveTask(task, date, overload)} />}
          <div className={view === 'grid' ? 'planning-days' : 'planning-days is-hidden'}>
            {days.map((date) => {
              const key = toDateKey(date);
              const dayTasks = tasks.filter((task) => task.due_date === key);
              return <section className={'planning-day' + (key === todayKey ? ' is-today' : '')} key={key}>
                <div className="planning-day-head"><span>{dateLabel(date, { weekday: 'short' })}</span><strong>{dateLabel(date, { day: 'numeric' })}</strong><small>{dayTasks.length} {dayTasks.length === 1 ? 'item' : 'items'}</small></div>
                <div className="planning-day-list">{dayTasks.length ? dayTasks.map(renderTask) : <span className="planning-day-empty">Nothing scheduled</span>}</div>
              </section>;
            })}
          </div>
          <div className="planning-backlog-grid">
            <section className="planning-backlog"><div className="planning-backlog-head"><div><span className="kicker">NEEDS A NEW DATE</span><h3>Past due</h3></div><span>{overdue.length}</span></div>{overdue.length ? overdue.map(renderTask) : <p className="planning-empty-copy">No overdue tasks. Good.</p>}</section>
            <section className="planning-backlog"><div className="planning-backlog-head"><div><span className="kicker">WHEN YOU'RE READY</span><h3>Unscheduled</h3></div><span>{unscheduled.length}</span></div>{unscheduled.length ? unscheduled.slice(0, 8).map(renderTask) : <p className="planning-empty-copy">Every open task has a date, or is complete.</p>}{unscheduled.length > 8 && <p className="planning-empty-copy">And {unscheduled.length - 8} more. Open your projects to review them.</p>}</section>
          </div>
          <div className="planning-footer"><span><CalendarDays size={14} /> Dates are planning guides, not promises.</span><button onClick={onOpenPlans}>Manage goals and tasks <ArrowRight size={14} /></button></div>
        </>
      )}
    </section>
  );
}
