import { useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, Check, Circle, Flag, Goal, ListTodo, RefreshCw, Clock3, Sprout } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { priorityScore } from '../modules/today/priority';
import GravityWell from './GravityWell';
import { mapEntitiesToLatticeItems, type EntityViewRow, type LatticeItem } from '../modules/lattice/graph';

type Item = LatticeItem;
type ScheduleEntry = { id:string; title:string; start_time:string; end_time:string; category:string; recurring:boolean };
type Habit = { id:string; title:string; weekdays:number[] };
type HabitEntry = { habit_id:string };

const localDate = (date: Date) => {
  const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const labelDate = (value: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value + 'T12:00:00'));
const timeLabel = (value:string) => new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date('2000-01-01T'+value.slice(0,5)+':00'));

export default function TodayBrief({ onOpenPlans, userId }: { onOpenPlans: () => void; userId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitEntries, setHabitEntries] = useState<HabitEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const today = localDate(new Date());
  const weekday = new Date().getDay();

  const load = async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const [lifeResult, blockResult, routineResult, habitResult, entryResult] = await Promise.all([
      supabase.schema('public').from('entities_v').select('id,user_id,kind,title,body,source_table,source_id,created_at,archived_at').eq('user_id', userId).in('kind', ['goal','project','task']).is('archived_at', null),
      supabase.from('time_blocks').select('id,title,start_time,end_time,category').eq('block_date', today).order('start_time'),
      supabase.from('routine_templates').select('id,title,start_time,end_time,weekdays,category').eq('active', true),
      supabase.from('habits').select('id,title,weekdays').eq('active', true),
      supabase.from('habit_entries').select('habit_id').eq('entry_date', today),
    ]);
    const firstError = lifeResult.error || blockResult.error || routineResult.error || habitResult.error || entryResult.error;
    if (firstError) setError('Some parts of your day could not be loaded: ' + firstError.message);
    else {
      setItems(mapEntitiesToLatticeItems((lifeResult.data || []) as EntityViewRow[]));
      const blocks = (blockResult.data || []).map((b:any)=>({...b,recurring:false}));
      const routines = (routineResult.data || []).filter((r:any)=>r.weekdays.includes(weekday)).map((r:any)=>({...r,recurring:true}));
      setSchedule([...blocks,...routines].sort((a,b)=>a.start_time.localeCompare(b.start_time)) as ScheduleEntry[]);
      setHabits((habitResult.data || []) as Habit[]);
      setHabitEntries((entryResult.data || []) as HabitEntry[]);
      setError('');
    }
    setLoading(false);
  };

  useEffect(() => { void load(); }, [userId]);

  const weekEndDate = new Date(); weekEndDate.setDate(weekEndDate.getDate() + 7);
  const weekEnd = localDate(weekEndDate);
  const activeTasks = items.filter(item => item.kind === 'task' && item.status === 'active');
  const overdue = activeTasks.filter(item => item.due_date && item.due_date < today).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const dueToday = activeTasks.filter(item => item.due_date === today);
  const comingUp = activeTasks.filter(item => item.due_date && item.due_date > today && item.due_date <= weekEnd).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const undated = activeTasks.filter(item => !item.due_date);
  const focusTasks = [...overdue, ...dueToday, ...comingUp, ...undated].sort((a,b)=>priorityScore({dueDate:b.due_date,priority:b.priority,goalWeight:b.parent_id?1:.45,neglectDays:Math.max(0,Math.floor((Date.now()-new Date(b.created_at).getTime())/86400000))})-priorityScore({dueDate:a.due_date,priority:a.priority,goalWeight:a.parent_id?1:.45,neglectDays:Math.max(0,Math.floor((Date.now()-new Date(a.created_at).getTime())/86400000))})).slice(0,5);
  const goals = items.filter(item => item.kind === 'goal' && item.status === 'active');
  const projects = items.filter(item => item.kind === 'project' && item.status === 'active');
  const completedTasks = items.filter(item => item.kind === 'task' && item.status === 'completed').length;
  const plannedHabits = habits.filter(habit=>habit.weekdays.includes(weekday));
  const completedHabitIds = new Set(habitEntries.map(entry=>entry.habit_id));
  const nextBlock = schedule.find(block=>block.end_time.slice(0,5)>new Date().toTimeString().slice(0,5));
  const toMinutes = (value:string) => { const [h,m]=value.slice(0,5).split(':').map(Number); return h*60+m; };
  const nowMinutes=new Date().getHours()*60+new Date().getMinutes();
  const nextThreeHours=schedule.filter(block=>toMinutes(block.start_time)<nowMinutes+180&&toMinutes(block.end_time)>nowMinutes);
  const overlaps = schedule.flatMap((block,index) => schedule.slice(index+1).flatMap(other =>
    toMinutes(other.start_time)<toMinutes(block.end_time) && toMinutes(other.end_time)>toMinutes(block.start_time)
      ? [{first:block.title,second:other.title}]
      : []
  ));
  const scheduledMinutes=schedule.reduce((sum,block)=>sum+Math.max(0,toMinutes(block.end_time)-toMinutes(block.start_time)),0);
  const planningSignals = [
    ...(overlaps.length ? [{title:'Some scheduled blocks overlap',detail:overlaps.slice(0,2).map(x=>x.first+' / '+x.second).join(' · ')}] : []),
    ...(scheduledMinutes>=480 ? [{title:'Your calendar contains 8+ planned hours',detail:'That is a full planned day before accounting for transitions or unexpected changes.'}] : []),
    ...(dueToday.length>=4 ? [{title:`${dueToday.length} tasks are dated for today`,detail:'Check whether all of them still belong on today’s list.'}] : []),
  ];

  const markDone = async (item: Item) => {
    if (!supabase) return;
    const table = item.source_table === 'tasks' ? 'tasks' : item.source_table === 'amstreem.life_items' ? 'life_items' : null;
    if (!table) { setError('This task source cannot be sent to Airlock safely yet.'); return; }
    const after = item.source_table === 'tasks'
      ? { ...item.body, done: true, status: 'completed' }
      : { ...item.body, status: 'completed' };
    const { error: proposalError } = await supabase.schema('public').from('proposals').insert({
      user_id: userId,
      kind: 'complete_task',
      payload: { table, entity_id: item.source_id, before: item.body, after },
      diff: { summary: 'Complete task “' + item.title + '”.', before: { status: item.status }, after: { status: 'completed' } },
      risk: 'low',
      status: 'pending',
    });
    if (proposalError) { setError('Could not prepare this task for Airlock: ' + proposalError.message); return; }
    setNotice('Completion proposal sent to Airlock. The task will change after approval.');
    setError('');
  };

  const sectionTitle = overdue.length ? 'Needs a little attention' : dueToday.length ? 'On the table today' : comingUp.length ? 'Coming into view' : 'Your next steps';

  return (
    <section className="today-brief">
      <div className="today-brief-head">
        <div><span className="kicker">A CLEARER VIEW OF YOUR DAY</span><h2>What matters <em>right now.</em></h2><p>A practical view of the plans you've chosen to keep.</p></div>
        <button className="today-refresh" onClick={() => void load()} aria-label="Refresh today's overview"><RefreshCw size={15}/></button>
      </div>
      {loading ? <div className="today-loading">Gathering your plans…</div> : error ? <div className="today-error">{error}</div> : (
        <>
          <div className="today-stats">
            <div><Goal size={16}/><strong>{goals.length}</strong><span>ACTIVE GOALS</span></div>
            <div><Flag size={16}/><strong>{projects.length}</strong><span>PROJECTS</span></div>
            <div><ListTodo size={16}/><strong>{activeTasks.length}</strong><span>OPEN TASKS</span></div>
            <div><Check size={16}/><strong>{completedTasks}</strong><span>DONE SO FAR</span></div>
          </div>
          <GravityWell tasks={focusTasks} schedule={schedule} scheduledMinutes={scheduledMinutes} nextBlocks={nextThreeHours} morningRead={planningSignals[0] ? planningSignals[0].title + ': ' + planningSignals[0].detail : "No schedule collisions are currently visible in your saved plans."} onComplete={markDone} />
          <div className="today-rhythm">
            <div className="today-rhythm-head"><div><span className="kicker">YOUR DAY, IN CONTEXT</span><h3>Today's rhythm</h3></div><span>{schedule.length} planned blocks</span></div>
            <div className="today-rhythm-grid">
              <div className="today-rhythm-column"><div className="today-rhythm-label"><Clock3 size={13}/> SCHEDULE</div>
                {schedule.length ? schedule.slice(0,4).map(block=><div className="today-rhythm-item" key={block.id}><strong>{block.title}</strong><span>{timeLabel(block.start_time)} – {timeLabel(block.end_time)}{block.recurring?' · ROUTINE':''}</span></div>):<p className="today-rhythm-empty">No time blocks or routines planned today.</p>}
                {nextBlock&&<p className="today-rhythm-next">Next upcoming: <strong>{nextBlock.title}</strong></p>}
              </div>
              <div className="today-rhythm-column"><div className="today-rhythm-label"><Sprout size={13}/> HABITS</div>
                {plannedHabits.length ? <><div className="today-habit-count"><strong>{plannedHabits.filter(h=>completedHabitIds.has(h.id)).length}</strong><span>of {plannedHabits.length} planned check-ins recorded</span></div><div className="today-habit-list">{plannedHabits.slice(0,4).map(h=><span key={h.id} className={completedHabitIds.has(h.id)?'recorded':''}>{completedHabitIds.has(h.id)?'✓':'○'} {h.title}</span>)}</div></>:<p className="today-rhythm-empty">No habits scheduled for today.</p>}
              </div>
            </div>
            <p className="today-rhythm-note">This shows what you've planned and recorded here—not everything happening in your life.</p>
          </div>
          {planningSignals.length>0&&<div className="today-planning-signals"><div className="today-rhythm-label"><CalendarClock size={13}/> PLANNING CHECK</div>{planningSignals.map((signal,i)=><div className="today-planning-signal" key={i}><strong>{signal.title}</strong><span>{signal.detail}</span></div>)}<p>These are prompts to review—not automatic changes. Amstreem has not moved or cancelled anything.</p></div>}
          <div className="today-focus">
            {notice && <p className="today-proposal-notice" role="status">{notice}</p>}
            <div className="today-focus-title"><div><span className="kicker">YOUR ATTENTION</span><h3>{sectionTitle}</h3></div><span className="today-count">{focusTasks.length} {focusTasks.length === 1 ? 'NEXT STEP' : 'NEXT STEPS'}</span></div>
            {focusTasks.length ? <div className="today-task-list">{focusTasks.map(item => {
              const dueLabel = item.due_date ? item.due_date < today ? 'Overdue · ' + labelDate(item.due_date) : item.due_date === today ? 'Due today' : labelDate(item.due_date) : 'No date set';
              const parent = item.parent_id ? items.find(row => row.id === item.parent_id) : null;
              return <article className="today-task" key={item.id} data-lens-target={item.id} data-lens-parent={item.parent_id || ""} data-lens-kind={item.kind}>
                <button className="today-task-check" onClick={() => void markDone(item)} aria-label={`Complete ${item.title}`}><Circle size={17}/></button>
                <div className="today-task-copy"><strong>{item.title}</strong><span>{dueLabel}{parent ? ' · ' + parent.title : ''}</span></div>
                {item.priority === 'high' && <span className="today-priority">HIGH</span>}
              </article>;
            })}</div> : <div className="today-clear"><Check size={18}/><div><strong>Nothing pressing in your task list.</strong><span>{goals.length || projects.length ? 'Your bigger plans are here whenever you want to move them forward.' : 'Add a goal or task when something matters enough to make room for it.'}</span></div></div>}
            {undated.length > 5 && <p className="today-more">{undated.length - Math.max(0, 5 - overdue.length - dueToday.length - comingUp.length)} more tasks have no due date.</p>}
          </div>
          <div className="today-brief-foot"><span><CalendarClock size={13}/> {overdue.length ? `${overdue.length} overdue` : dueToday.length ? `${dueToday.length} due today` : comingUp.length ? `${comingUp.length} due this week` : 'No dated tasks demanding attention'}</span><button onClick={onOpenPlans}>Open your plans <ArrowRight size={14}/></button></div>
        </>
      )}
    </section>
  );
}
