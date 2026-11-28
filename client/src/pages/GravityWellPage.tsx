import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Clock3, Focus, Gauge, Sparkles, Target } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, json } from '../lib/api';
import { Ink } from '../design/Ink';
import { PageHeader } from '../components/ui';
import { deadlinePressure, priorityScore } from '../modules/today/priority-score.mjs';
import './gravity-well.css';

type Task = { id: number; title: string; detail?: string; due_date: string | null; done: number; goal_title?: string | null; project_title?: string | null; updated_at?: string; created_at?: string; estimated_minutes?: number };
type Goal = { id: number; title: string; target_date: string | null; status: string; focus_minutes?: number };
type AgendaItem = { id: string | number; title: string; startAt: string; allDay: boolean };
type Briefing = { briefing?: { agenda?: AgendaItem[] } } | null;

const localToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const energyOptions = [{ value: 0.35, label: 'Low' }, { value: 0.65, label: 'Steady' }, { value: 1, label: 'High' }];

function neglectFor(task: Task, today: string) {
  const stamp = task.updated_at || task.created_at;
  if (!stamp) return 0.45;
  const age = Math.max(0, (Date.parse(today + 'T12:00:00Z') - Date.parse(stamp)) / 86400000);
  return Math.min(1, age / 14);
}

export function GravityWellPage() {
  const client = useQueryClient();
  const reduceMotion = useReducedMotion();
  const today = localToday();
  const [energy, setEnergy] = useState(0.65);
  const [focusHours, setFocusHours] = useState(4);
  const [completedLocally, setCompletedLocally] = useState<number[]>([]);
  const tasks = useQuery({ queryKey: ['tasks'], queryFn: () => api<Task[]>('/tasks') });
  const goals = useQuery({ queryKey: ['goals'], queryFn: () => api<Goal[]>('/goals') });
  const briefing = useQuery({ queryKey: ['atlas-briefing', today], queryFn: () => api<Briefing>('/briefing'), refetchInterval: 300000 });

  const openTasks = (tasks.data || []).filter(task => !task.done && !completedLocally.includes(task.id));
  const scored = useMemo(() => openTasks.map(task => {
    const linkedGoal = (goals.data || []).find(goal => goal.title === task.goal_title);
    const goalWeight = linkedGoal ? (linkedGoal.status === 'active' ? 0.9 : 0.55) : task.goal_title ? 0.65 : 0.25;
    const score = priorityScore({
      deadlinePressure: deadlinePressure(task.due_date, today),
      goalWeight,
      neglect: neglectFor(task, today),
      statedEnergy: energy
    });
    return { ...task, score, effort: Math.max(15, task.estimated_minutes || 60) };
  }).sort((a, b) => b.score - a.score || a.id - b.id), [openTasks, goals.data, today, energy]);

  const centre = scored[0];
  const visible = scored.slice(0, 7);
  const totalPlannedHours = scored.reduce((sum, item) => sum + item.effort, 0) / 60;
  const visiblePlannedHours = visible.reduce((sum, item) => sum + item.effort, 0) / 60;
  const scheduledHours = Math.min(totalPlannedHours, focusHours + Math.max(0, scored.length - 7) * 0.25);
  const loadRatio = focusHours > 0 ? scheduledHours / focusHours : scheduledHours ? 2 : 0;
  const overBudget = loadRatio > 1;
  const completion = useMutation({
    mutationFn: (task: Task) => api<Task>('/tasks/' + task.id, json('PATCH', { done: 1 })),
    onMutate: async task => {
      await client.cancelQueries({ queryKey: ['tasks'] });
      const previous = client.getQueryData<Task[]>(['tasks']);
      setCompletedLocally(ids => [...ids, task.id]);
      client.setQueryData<Task[]>(['tasks'], current => current?.map(item => item.id === task.id ? { ...item, done: 1 } : item));
      return { previous };
    },
    onError: (_error, task, context) => {
      setCompletedLocally(ids => ids.filter(id => id !== task.id));
      if (context?.previous) client.setQueryData(['tasks'], context.previous);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['tasks'] });
      void client.invalidateQueries({ queryKey: ['overview'] });
    }
  });
  const deadline = useMutation({
    mutationFn: ({ task, due_date }: { task: Task; due_date: string | null }) => api<Task>('/tasks/' + task.id, json('PATCH', { due_date })),
    onMutate: async ({ task, due_date }) => {
      await client.cancelQueries({ queryKey: ['tasks'] });
      const previous = client.getQueryData<Task[]>(['tasks']);
      client.setQueryData<Task[]>(['tasks'], current => current?.map(item => item.id === task.id ? { ...item, due_date } : item));
      return { previous };
    },
    onError: (_error, _variables, context) => { if (context?.previous) client.setQueryData(['tasks'], context.previous); },
    onSettled: () => { void client.invalidateQueries({ queryKey: ['tasks'] }); }
  });

  const nextThree = useMemo(() => {
    const now = new Date();
    const horizon = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const agenda = (briefing.data?.briefing?.agenda || []).filter(item => {
      if (item.allDay) return false;
      const start = new Date(item.startAt);
      return Number.isFinite(start.getTime()) && start >= now && start <= horizon;
    }).map(item => ({ id: String(item.id), title: item.title, at: new Date(item.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), kind: 'Calendar' }));
    const taskSlots = scored.slice(0, Math.max(0, 3 - agenda.length)).map((task, index) => ({ id: String(task.id), title: task.title, at: index === 0 ? 'Next' : '+' + index + 'h', kind: 'Priority' }));
    return [...agenda, ...taskSlots].slice(0, 3);
  }, [briefing.data, scored]);

  const read = overBudget
    ? 'Your planned focus exceeds the hours you set aside. Choose one meaningful task and leave room to recover.'
    : centre
      ? `Your strongest next move is “${centre.title}”. Protect a clear block for it before the day fills up.`
      : 'Your task list is clear. Keep the day spacious and choose deliberately when something new arrives.';

  const ringPercent = Math.min(100, loadRatio * 100);
  const ringStyle = { background: `conic-gradient(${overBudget ? 'var(--am-danger)' : 'var(--am-accent-500)'} ${ringPercent}%, var(--am-bg-3) 0)` };
  const radius = 122;
  const orbital = (index: number, total: number) => {
    const angle = (Math.PI * 2 * index / Math.max(1, total)) - Math.PI / 2;
    const distance = 116 + (index % 2) * 30;
    return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  };

  return <main className="gravity-page atlas-primitives">
    <PageHeader eyebrow="TODAY / ATTENTION" title="Gravity Well" description="One clear centre. Everything else can wait its turn." />
    <section className="gravity-layout" aria-label="Today's focus">
      <div className="gravity-stage">
        <div className="gravity-budget" style={ringStyle} role="img" aria-label={`Attention budget: ${scheduledHours.toFixed(1)} of ${focusHours} hours planned`}>
          <div className="gravity-budget__inner">
            <span className="gravity-budget__label"><Gauge size={14}/> ATTENTION BUDGET</span>
            <strong>{scheduledHours.toFixed(1)}<small> / {focusHours}h</small></strong>
            <span className={overBudget ? 'is-danger' : ''}>{overBudget ? 'Over capacity' : 'Within capacity'}</span>
          </div>
        </div>
        <div className="gravity-orbit" aria-label="Priority orbit">
          <div className="gravity-core" />
          <AnimatePresence mode="popLayout">
            {visible.map((task, index) => {
              const pos = index === 0 ? { x: 0, y: 0 } : orbital(index - 1, Math.max(1, visible.length - 1));
              return <motion.article layout key={task.id} className={`gravity-object ${index === 0 ? 'is-centre' : ''}`}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.82 }}
                animate={{ opacity: 1, scale: index === 0 ? 1 : 0.88, x: pos.x, y: pos.y }}
                exit={reduceMotion ? undefined : { opacity: 0, scale: 0.7 }}
                transition={reduceMotion ? { duration: 0.01 } : { type: 'spring', stiffness: 260, damping: 24, layout: { duration: 0.22 } }}>
                <span className="gravity-object__rank">{index === 0 ? 'NOW' : String(index + 1).padStart(2, '0')}</span>
                <strong>{task.title}</strong>
                <small>{task.due_date ? task.due_date === today ? 'Due today' : task.due_date < today ? 'Overdue' : 'Due ' + task.due_date : task.goal_title || 'Open task'}</small>
                <div className="gravity-object__actions">
                  <button type="button" onClick={() => completion.mutate(task)} aria-label={`Complete ${task.title}`}><Check size={14}/> Done</button>
                  <input aria-label={`Change deadline for ${task.title}`} type="date" value={task.due_date || ''} onChange={event => deadline.mutate({ task, due_date: event.target.value || null })}/>
                </div>
              </motion.article>;
            })}
          </AnimatePresence>
          {!visible.length && <div className="gravity-empty"><Sparkles size={24}/><strong>Nothing pulling at you.</strong><span>Add a task when you're ready.</span></div>}
        </div>
      </div>
      <aside className="gravity-controls">
        <section className="gravity-panel">
          <div className="gravity-panel__heading"><Focus size={16}/><h2>Energy, stated by you</h2></div>
          <div className="gravity-energy" role="group" aria-label="Current energy">
            {energyOptions.map(option => <button key={option.value} type="button" aria-pressed={energy === option.value} onClick={() => setEnergy(option.value)}>{option.label}</button>)}
          </div>
          <label className="gravity-range"><span>Focus hours available today</span><strong>{focusHours}h</strong><input type="range" min="1" max="12" step="0.5" value={focusHours} onChange={event => setFocusHours(Number(event.target.value))}/></label>
          <p className="gravity-muted">{visiblePlannedHours.toFixed(1)}h estimated across the visible priorities</p>
        </section>
        <section className="gravity-panel gravity-next">
          <div className="gravity-panel__heading"><Clock3 size={16}/><h2>Next 3 hours</h2></div>
          {nextThree.length ? nextThree.map(item => <div className="gravity-next__item" key={item.id}><time>{item.at}</time><div><strong>{item.title}</strong><small>{item.kind}</small></div></div>) : <p className="gravity-muted">No scheduled events in the next three hours.</p>}
        </section>
        <section className="gravity-panel gravity-read">
          <span className="gravity-read__label">MORNING READ</span>
          <Ink state="observed" source="task data" recordedAt={new Date()} confidence={0.86}>{read}</Ink>
        </section>
      </aside>
    </section>
    {scored.length > 7 && <p className="gravity-more">{scored.length - 7} more items are held beyond the well. Open your tasks to see everything.</p>}
  </main>;
}
