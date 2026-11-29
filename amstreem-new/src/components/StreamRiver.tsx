import { useMemo, useState } from 'react';
import { Droplets, GripVertical, Wind } from 'lucide-react';
import type { WorkspaceLifeItem } from '../data/life-items';

type Task = WorkspaceLifeItem;
type Day = { date: Date; key: string };
type Draft = { start: string; effort: number };

const toLocalInput = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
};

const fromLocalInput = (value: string) => value ? new Date(value).toISOString() : null;

export default function StreamRiver({
  tasks,
  days,
  onMove,
  onSchedule,
  savingId,
}: {
  tasks: Task[];
  days: Day[];
  onMove: (task: Task, date: string) => void;
  onSchedule: (task: Task, startAt: string | null, effort: number) => void;
  savingId: string;
}) {
  const [capacity, setCapacity] = useState(6);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const estimates = useMemo(() => Object.fromEntries(tasks.map(task => [
    task.id,
    drafts[task.id]?.effort ?? task.estimated_effort_minutes ?? 60,
  ])), [tasks, drafts]);
  const active = tasks.filter(task => task.status === 'active');
  const unscheduled = active.filter(task => !task.due_date);
  const dateTasks = (key: string) => active.filter(task => task.due_date === key);
  const draftFor = (task: Task): Draft => drafts[task.id] ?? {
    start: toLocalInput(task.scheduled_start_at),
    effort: task.estimated_effort_minutes ?? 60,
  };
  const setDraft = (task: Task, update: Partial<Draft>) => setDrafts(current => ({
    ...current,
    [task.id]: { ...draftFor(task), ...update },
  }));
  const drop = (event: React.DragEvent, day: string) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    const task = tasks.find(item => item.id === id);
    if (task) onMove(task, day);
  };
  const stone = (task: Task) => {
    const draft = draftFor(task);
    const canEdit = task.source_table === 'amstreem.life_items' || task.source_table === 'tasks';
    const dirty = draft.start !== toLocalInput(task.scheduled_start_at) ||
      draft.effort !== (task.estimated_effort_minutes ?? 60);
    return (
      <article className={'river-stone priority-' + task.priority} key={task.id}
        draggable={canEdit} aria-disabled={!canEdit}
        onDragStart={event => {
          if (!canEdit) { event.preventDefault(); return; }
          event.dataTransfer.setData('text/plain', task.id);
        }}>
        <div className="river-stone-title"><GripVertical size={12}/><strong>{task.title}</strong></div>
        <label className="river-start-label">START TIME
          <input aria-label={'Start time for ' + task.title} type="datetime-local" step="900"
            value={draft.start} disabled={!canEdit || savingId === task.id}
            onChange={event => setDraft(task, { start: event.target.value })}/>
        </label>
        <label className="river-effort-label">EFFORT · {draft.effort} MIN
          <input aria-label={'Estimated effort for ' + task.title} type="range" min="15" max="480" step="15"
            value={draft.effort} disabled={!canEdit || savingId === task.id}
            onChange={event => setDraft(task, { effort: Number(event.target.value) })}/>
        </label>
        {dirty && <button type="button" className="river-save" disabled={!canEdit || savingId === task.id}
          onClick={() => onSchedule(task, fromLocalInput(draft.start), draft.effort)}>
          {savingId === task.id ? 'Saving…' : 'Save schedule'}
        </button>}
        {!dirty && <span className="river-duration">{Math.round(draft.effort / 60 * 10) / 10}h planned</span>}
      </article>
    );
  };

  return (
    <section className="stream-view">
      <div className="stream-heading">
        <div><span className="kicker"><Droplets size={12}/> STREAM · WEEKLY RIVER</span>
          <h3>Let your time take shape.</h3>
          <p>Drag a task to another day, set a start time in 15-minute increments, and save its effort estimate. Legacy workspace changes wait for Airlock approval.</p>
        </div>
        <label>DAILY CAPACITY <strong>{capacity}h</strong>
          <input type="range" min="2" max="12" step="1" value={capacity} onChange={event => setCapacity(Number(event.target.value))}/>
        </label>
      </div>
      <div className="river-days">
        {days.map(day => {
          const dayTasks = dateTasks(day.key);
          const total = dayTasks.reduce((sum, task) => sum + estimates[task.id], 0);
          const overloaded = total > capacity * 60;
          return (
            <section className={overloaded ? 'river-day overloaded' : 'river-day'} key={day.key}
              onDragOver={event => event.preventDefault()} onDrop={event => drop(event, day.key)}>
              <div className="river-day-head">
                <strong>{new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(day.date)}</strong>
                <span>{(total / 60).toFixed(1)} / {capacity}h</span>
              </div>
              <div className="river-channel"><i style={{ width: Math.min(100, capacity / 12 * 100) + '%' }}/>
                {overloaded && <span className="river-eddy"><Wind size={13}/> EDDY · OVER CAPACITY</span>}
              </div>
              <div className="river-stones">{dayTasks.map(stone)}
                {!dayTasks.length && <span className="river-empty">Drop a task here</span>}
              </div>
            </section>
          );
        })}
      </div>
      <section className="river-backlog">
        <div><span className="kicker">UNSCHEDULED STONES</span><p>Give a task a place when you are ready.</p></div>
        <div className="river-stones">{unscheduled.length ? unscheduled.slice(0, 8).map(stone) :
          <span className="river-empty">Nothing waiting here.</span>}</div>
      </section>
    </section>
  );
}
