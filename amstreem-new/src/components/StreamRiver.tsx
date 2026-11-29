import { useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { Droplets, GripVertical, Wind } from 'lucide-react';
import type { LatticeItem } from '../modules/lattice/graph';
import { findNextAvailableDate, isOverCapacity } from '../modules/planning/capacity';

type Task = LatticeItem;
type Day = { date: Date; key: string };
type Commitment = { id: string; title: string; date: string; start_time: string; end_time: string };

const minutes = (value: string) => {
  const [hours, mins] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + mins;
};

export default function StreamRiver({
  tasks,
  days,
  commitments,
  onMove,
}: {
  tasks: Task[];
  days: Day[];
  commitments: Commitment[];
  onMove: (task: Task, date: string, overload: boolean) => void;
}) {
  const [capacity, setCapacity] = useState(6);
  const [effort, setEffort] = useState<Record<string, number>>({});
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{ task: Task; day: string; suggestedDate: string | null } | null>(null);
  const [notice, setNotice] = useState('');
  const estimates = useMemo(() => Object.fromEntries(tasks.map((task) => [task.id, effort[task.id] ?? 60])), [tasks, effort]);
  const active = tasks.filter((task) => task.status === 'active');
  const unscheduled = active.filter((task) => !task.due_date);
  const dateTasks = (key: string) => active.filter((task) => task.due_date === key);
  const fixedMinutes = (key: string) => commitments
    .filter((block) => block.date === key)
    .reduce((sum, block) => sum + Math.max(0, minutes(block.end_time) - minutes(block.start_time)), 0);
  const taskMinutes = (key: string) => dateTasks(key).reduce((sum, task) => sum + estimates[task.id], 0);
  const taskMinutesByDay = Object.fromEntries(days.map((day) => [day.key, taskMinutes(day.key)]));
  const fixedMinutesByDay = Object.fromEntries(days.map((day) => [day.key, fixedMinutes(day.key)]));
  const overloaded = (key: string, incoming?: Task) => {
    const incomingMinutes = incoming && incoming.due_date !== key ? estimates[incoming.id] ?? 60 : 0;
    return isOverCapacity(taskMinutes(key), fixedMinutes(key), incomingMinutes, capacity);
  };
  const nextAvailableDate = (task: Task, currentDay: string) =>
    findNextAvailableDate(days, currentDay, taskMinutesByDay, fixedMinutesByDay, estimates[task.id] ?? 60, capacity);

  const drop = (event: DragEvent, day: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    const task = tasks.find((candidate) => candidate.id === id);
    setDraggingTaskId(null);
    setHoverDay(null);
    if (!task) return;
    if (overloaded(day, task)) {
      setPendingConflict({ task, day, suggestedDate: nextAvailableDate(task, day) });
      setNotice('The channel would exceed the capacity you set. Nothing has moved.');
      return;
    }
    onMove(task, day, false);
    setNotice('Move proposal sent to Airlock. The calendar changes after approval.');
    setPendingConflict(null);
  };

  const resolve = () => {
    if (!pendingConflict?.suggestedDate) return;
    onMove(pendingConflict.task, pendingConflict.suggestedDate, true);
    setNotice('Capacity resolution proposal sent to Airlock for review.');
    setPendingConflict(null);
  };

  const stone = (task: Task) => (
    <article
      className={'river-stone priority-' + task.priority}
      key={task.id}
      draggable
      style={{ flexGrow: Math.max(1, estimates[task.id] / 60), flexBasis: 0 }}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', task.id);
        setDraggingTaskId(task.id);
        setNotice('');
      }}
      onDragEnd={() => { setDraggingTaskId(null); setHoverDay(null); }}
    >
      <GripVertical size={12} />
      <strong>{task.title}</strong>
      <span>{Math.round(estimates[task.id] / 60 * 10) / 10}h</span>
      <label aria-label={'Effort estimate for ' + task.title + ' in 15 minute steps'}>
        <input type="range" min="15" max="240" step="15" value={estimates[task.id]} onChange={(event) => setEffort((current) => ({ ...current, [task.id]: Number(event.target.value) }))} />
      </label>
    </article>
  );

  return (
    <section className="stream-view">
      <svg className="river-filter-defs" aria-hidden="true">
        <defs>
          <filter id="river-turbulence">
            <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" seed="2" />
            <feDisplacementMap in="SourceGraphic" scale="5" />
          </filter>
        </defs>
      </svg>
      <div className="stream-heading">
        <div>
          <span className="kicker"><Droplets size={12} /> STREAM · WEEKLY RIVER</span>
          <h3>Let your time take shape.</h3>
          <p>Stone width reflects effort. Fixed commitments narrow your available channel. Overload is previewed before a move; every reschedule waits in Airlock.</p>
        </div>
        <label>DAILY CAPACITY <strong>{capacity}h</strong><input type="range" min="2" max="12" step="1" value={capacity} onChange={(event) => setCapacity(Number(event.target.value))} /></label>
      </div>
      {notice && <p className="river-notice" role="status">{notice}</p>}
      <div className="river-days">
        {days.map((day) => {
          const dayTasks = dateTasks(day.key);
          const total = taskMinutes(day.key);
          const fixed = fixedMinutes(day.key);
          const isOverloaded = overloaded(day.key);
          const incoming = draggingTaskId ? tasks.find((task) => task.id === draggingTaskId) : undefined;
          const previewOverload = hoverDay === day.key && incoming ? overloaded(day.key, incoming) : false;
          const remaining = Math.max(0, capacity * 60 - fixed);
          const commitmentBlocks = commitments.filter((block) => block.date === day.key);
          return (
            <section
              className={'river-day' + (isOverloaded ? ' overloaded' : '') + (previewOverload ? ' will-overload' : '')}
              key={day.key}
              onDragOver={(event) => { event.preventDefault(); setHoverDay(day.key); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setHoverDay(null); }}
              onDrop={(event) => drop(event, day.key)}
            >
              <div className="river-day-head">
                <strong>{new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(day.date)}</strong>
                <span>{(total / 60).toFixed(1)} task h · {(fixed / 60).toFixed(1)} fixed h / {capacity}h</span>
              </div>
              <div className="river-channel">
                <i style={{ width: Math.max(0, Math.min(100, remaining / (12 * 60) * 100)) + '%' }} />
                <div className="river-fixed-commitments">
                  {commitmentBlocks.map((block) => (
                    <span key={block.id} title={block.title} style={{ left: minutes(block.start_time) / 1440 * 100 + '%', width: Math.max(1, (minutes(block.end_time) - minutes(block.start_time)) / 1440 * 100) + '%' }} />
                  ))}
                </div>
                {(isOverloaded || previewOverload || (pendingConflict?.day === day.key)) && (
                  <div className="river-eddy">
                    <Wind size={13} /> EDDY · {previewOverload ? 'OVERLOAD PREVIEW' : 'OVER CAPACITY'}
                  </div>
                )}
              </div>
              {pendingConflict?.day === day.key && (
                <div className="river-resolve">
                  <span>{pendingConflict.suggestedDate ? 'Room found on ' + pendingConflict.suggestedDate : 'No free day in this week at the current capacity.'}</span>
                  <button type="button" disabled={!pendingConflict.suggestedDate} onClick={resolve}>Resolve · create proposal</button>
                </div>
              )}
              <div className="river-stones">
                {dayTasks.map(stone)}
                {!dayTasks.length && <span className="river-empty">Drop a task here</span>}
              </div>
            </section>
          );
        })}
      </div>
      <section className="river-backlog">
        <div><span className="kicker">UNSCHEDULED STONES</span><p>Give a task a place when you are ready.</p></div>
        <div className="river-stones">{unscheduled.length ? unscheduled.slice(0, 8).map(stone) : <span className="river-empty">Nothing waiting here.</span>}</div>
      </section>
    </section>
  );
}
