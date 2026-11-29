import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, Check, Circle, Flag, Goal, ListTodo, RefreshCw, Clock3, Sprout } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { priorityScore, rankByPriority } from '../modules/today/priority';
import { fetchWorkspaceLifeItems, proposeLegacyTaskChange, type WorkspaceLifeItem } from '../data/life-items';
import GravityWell from './GravityWell';
import { useLensTarget } from '../design/ContextLens';

type Item = WorkspaceLifeItem;
type ScheduleEntry = { id:string; title:string; start_time:string; end_time:string; recurring:boolean };
type Habit = { id:string; title:string; weekdays:number[] };
type HabitEntry = { habit_id:string };
type AiClaim = { id:string; text:string; state:'observed'|'suspected'|'recommended'; confidence:number|null };
type PendingAction = { id:string; target_title:string; explanation:string };

const localDate = (date: Date) => {
  const year = date.getFullYear(); const month = String(date.getMonth() + 1).padStart(2, '0'); const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const labelDate = (value: string) => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value + 'T12:00:00'));
const timeLabel = (value:string) => new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date('2000-01-01T'+value.slice(0,5)+':00'));

export default function TodayBrief({ userId, onOpenPlans, onOpenInsights, onQuickCapture }: { userId:string; onOpenPlans: () => void; onOpenInsights?: () => void; onQuickCapture?: (value?: string) => void }) {
  const lens = useLensTarget();
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setClock(new Date()), 30000); return () => window.clearInterval(timer); }, []);
  const [items, setItems] = useState<Item[]>([]);
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitEntries, setHabitEntries] = useState<HabitEntry[]>([]);
  const [claims, setClaims] = useState<AiClaim[]>([]);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [energyLevel, setEnergyLevel] = useState<'low' | 'steady' | 'high'>('steady');
  const [quickCapture, setQuickCapture] = useState('');

  const today = localDate(new Date());
  const weekday = new Date().getDay();

  const load = async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    try {
      const [lifeItems, blockResult, routineResult, habitResult, entryResult, claimResult, actionResult] = await Promise.all([
        fetchWorkspaceLifeItems(supabase),
        supabase.from('time_blocks').select('id,title,start_time,end_time').eq('block_date', today).order('start_time'),
        supabase.from('routine_templates').select('id,title,start_time,end_time,weekdays').eq('active', true),
        supabase.from('habits').select('id,title,weekdays').eq('active', true),
        supabase.from('habit_entries').select('habit_id').eq('entry_date', today),
        supabase.from('claims').select('id,text,state,confidence').eq('user_id', userId).in('state', ['observed','suspected','recommended']).order('created_at', { ascending: false }).limit(6),
        supabase.from('action_log').select('id,target_title,explanation').eq('user_id', userId).eq('status', 'awaiting_approval').order('created_at', { ascending: false }).limit(4),
      ]);
      const firstError = blockResult.error || routineResult.error || habitResult.error || entryResult.error || claimResult.error || actionResult.error;
      if (firstError) setError('Some parts of your day could not be loaded: ' + firstError.message);
      else {
        setItems(lifeItems);
        const blocks = (blockResult.data || []).map((b:any)=>({...b,recurring:false}));
        const routines = (routineResult.data || []).filter((r:any)=>r.weekdays.includes(weekday)).map((r:any)=>({...r,recurring:true}));
        setSchedule([...blocks,...routines].sort((a,b)=>a.start_time.localeCompare(b.start_time)) as ScheduleEntry[]);
        setHabits((habitResult.data || []) as Habit[]);
        setHabitEntries((entryResult.data || []) as HabitEntry[]);
        setClaims((claimResult.data || []) as AiClaim[]);
        setPendingActions((actionResult.data || []) as PendingAction[]);
        setError('');
      }
    } catch (loadError) {
      setError('Your workspace items could not be loaded: ' + (loadError instanceof Error ? loadError.message : 'Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const weekEndDate = new Date(); weekEndDate.setDate(weekEndDate.getDate() + 7);
  const weekEnd = localDate(weekEndDate);
  const activeTasks = items.filter(item => item.kind === 'task' && item.status === 'active');
  const overdue = activeTasks.filter(item => item.due_date && item.due_date < today).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const dueToday = activeTasks.filter(item => item.due_date === today);
  const comingUp = activeTasks.filter(item => item.due_date && item.due_date > today && item.due_date <= weekEnd).sort((a,b) => a.due_date!.localeCompare(b.due_date!));
  const undated = activeTasks.filter(item => !item.due_date);
  const itemById = new Map(items.map(item => [item.id, item]));
  const goalWeightFor = (item: Item) => {
    let parent = item.parent_id ? itemById.get(item.parent_id) : undefined;
    while (parent) {
      if (parent.kind === 'goal') return parent.priority === 'high' ? 1 : parent.priority === 'normal' ? 0.7 : 0.4;
      parent = parent.parent_id ? itemById.get(parent.parent_id) : undefined;
    }
    return 0.45;
  };
  const energyFit = energyLevel === 'low' ? 0.25 : energyLevel === 'high' ? 1 : 0.6;
  const scoreFor = (item: Item) => priorityScore({
    dueDate: item.due_date,
    priority: item.priority,
    goalWeight: goalWeightFor(item),
    neglectDays: Math.max(0, Math.floor((Date.now() - new Date(item.updated_at || item.created_at).getTime()) / 86400000)),
    energyFit,
  });
  const focusTasks = rankByPriority([...overdue, ...dueToday, ...comingUp, ...undated], scoreFor).slice(0, 5);
  const goals = items.filter(item => item.kind === 'goal' && item.status === 'active');
  const projects = items.filter(item => item.kind === 'project' && item.status === 'active');
  const completedTasks = items.filter(item => item.kind === 'task' && item.status === 'completed').length;
  const plannedHabits = habits.filter(habit=>habit.weekdays.includes(weekday));
  const completedHabitIds = new Set(habitEntries.map(entry=>entry.habit_id));
  const habitCompletion = plannedHabits.length ? plannedHabits.filter(habit=>completedHabitIds.has(habit.id)).length / plannedHabits.length : 0;
  const toMinutes = (value:string) => { const [h,m]=value.slice(0,5).split(':').map(Number); return h*60+m; };
  const nowMinutes=new Date().getHours()*60+new Date().getMinutes();
  const nextBlock = schedule.find(block=>toMinutes(block.start_time)>nowMinutes);
  const nextBlockMinutes = nextBlock ? toMinutes(nextBlock.start_time)-nowMinutes : null;
  const timelinePosition = Math.max(0, Math.min(100, ((nowMinutes - 360) / 960) * 100));
  const lagosHour = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',hour12:false}).format(clock));
  const lagosGreeting = lagosHour < 12 ? 'Good morning' : lagosHour < 18 ? 'Good afternoon' : 'Good evening';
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
    if (item.source_table === 'tasks' && item.kind === 'task') {
      try {
        await proposeLegacyTaskChange(supabase, item, item.user_id, { ...item.body, done: true }, {
          done: { from: item.body.done === true, to: true },
        }, 'task_status_change');
        setError('Completion prepared in Airlock. The task stays open until you approve it in Actions.');
      } catch (proposalError) {
        setError('Could not prepare completion. ' + (proposalError instanceof Error ? proposalError.message : 'Please try again.'));
      }
      return;
    }
    if (item.source_table !== 'amstreem.life_items') {
      setError('This item cannot be completed from Today yet. No change was made.');
      return;
    }
    const { error: updateError } = await supabase.from('life_items').update({ status: 'completed' }).eq('id', item.source_id).eq('user_id', item.user_id);
    if (updateError) { setError('Could not complete that task: ' + updateError.message); return; }
    await load();
    setError('');
  };

  const sectionTitle = overdue.length ? 'Needs a little attention' : dueToday.length ? 'On the table today' : comingUp.length ? 'Coming into view' : 'Your next steps';

  return (
    <section className="today-brief">
      <div className="today-brief-head">
        <div className="today-executive-copy"><span className="kicker">{lagosGreeting} · EXECUTIVE TELEMETRY · LAGOS LOCAL</span><h2>What matters <em>right now.</em></h2><p>A live view of the plans and intentions you've chosen to keep.</p>
          <div className="today-executive-meta"><span className="today-live-clock">{new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit',hour12:true}).format(clock)} <small>WAT · LAGOS</small></span><span className="today-energy-pill">FOCUS MODE · {energyLevel.toUpperCase()}</span></div>
        </div>
        <div className="today-head-actions">
          {onQuickCapture && <form className="today-capture-form" onSubmit={event => { event.preventDefault(); if (!quickCapture.trim()) { onQuickCapture(); return; } onQuickCapture(quickCapture.trim()); setQuickCapture(''); }}>
            <input aria-label="Quick capture" value={quickCapture} onChange={event => setQuickCapture(event.target.value)} placeholder="Capture a task, memory, or intention…" />
            <button type="submit" aria-label="Open quick capture"><span>↵</span></button>
          </form>}
          <button className="today-refresh" onClick={() => void load()} aria-label="Refresh today's overview"><RefreshCw size={15}/></button>
        </div>
      </div>
      {loading ? <div className="today-loading">Gathering your plans…</div> : error ? <div className="today-error">{error}</div> : (
        <>
          <div className="today-stats">
            <div><Goal size={16}/><strong>{goals.length}</strong><span>ACTIVE GOALS</span></div>
            <div><Flag size={16}/><strong>{projects.length}</strong><span>PROJECTS</span></div>
            <div><ListTodo size={16}/><strong>{activeTasks.length}</strong><span>OPEN TASKS</span></div>
            <div><Check size={16}/><strong>{completedTasks}</strong><span>DONE SO FAR</span></div>
          </div>
          <div className="today-energy-control" aria-label="State your available energy for today">
            <span className="kicker">YOUR STATED ENERGY · TODAY</span>
            <div role="group" aria-label="Available energy">
              {(['low', 'steady', 'high'] as const).map(level => <button type="button" key={level} aria-pressed={energyLevel === level} className={energyLevel === level ? 'selected' : ''} onClick={() => setEnergyLevel(level)}>{level === 'low' ? 'Low' : level === 'steady' ? 'Steady' : 'High'}</button>)}
            </div>
            <small>Only the level you choose is used; Amstreem does not infer it.</small>
          </div>
          <GravityWell tasks={focusTasks} scheduledMinutes={scheduledMinutes} nextBlocks={nextThreeHours} morningRead={planningSignals[0]?.title || "No schedule collisions are currently visible in your saved plans."} />
          <div className="today-rhythm">
            <div className="today-rhythm-head"><div><span className="kicker">YOUR DAY, IN CONTEXT</span><h3>Today's rhythm</h3></div><span>{schedule.length} planned blocks</span></div>
            <div className="today-time-ribbon" aria-label="Today's saved time blocks">
              <div className="today-time-ribbon-head"><span>DAILY RHYTHM RIBBON</span><span>{new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',hour:'numeric',minute:'2-digit'}).format(clock)} WAT</span></div>
              <div className="today-time-ribbon-track">
                <div className="today-time-needle" style={{ left: timelinePosition + '%' }}><span>NOW</span></div>
                {schedule.slice(0,6).map(block=><div className="today-time-ribbon-block" key={block.id} title={block.title + ' · ' + timeLabel(block.start_time)}><strong>{block.title}</strong><span>{timeLabel(block.start_time)}</span></div>)}
                {!schedule.length && <span className="today-time-ribbon-empty">Your timeline is open. Add a block in Plan.</span>}
              </div>
            </div>
            <div className="today-rhythm-grid">
              <div className="today-rhythm-column"><div className="today-rhythm-label"><Clock3 size={13}/> SCHEDULE</div>
                {schedule.length ? schedule.slice(0,4).map(block=><div className="today-rhythm-item" key={block.id}><strong>{block.title}</strong><span>{timeLabel(block.start_time)} – {timeLabel(block.end_time)}{block.recurring?' · ROUTINE':''}</span></div>):<p className="today-rhythm-empty">No time blocks or routines planned today.</p>}
                {nextBlock&&<p className="today-rhythm-next">Next up in <strong>{nextBlockMinutes} min</strong>: {nextBlock.title}</p>}
              </div>
              <div className="today-rhythm-column"><div className="today-rhythm-label"><Sprout size={13}/> HABITS</div>
                {plannedHabits.length ? <><div className="today-habit-count"><div className="today-habit-ring"><svg viewBox="0 0 48 48" role="img" aria-label={Math.round(habitCompletion*100) + ' percent of planned habits recorded'}><circle cx="24" cy="24" r="19"/><circle className="today-habit-ring-progress" cx="24" cy="24" r="19" style={{strokeDasharray:119.4,strokeDashoffset:119.4*(1-habitCompletion)}}/></svg><strong>{Math.round(habitCompletion*100)}%</strong></div><span>{plannedHabits.filter(h=>completedHabitIds.has(h.id)).length} of {plannedHabits.length} planned check-ins recorded</span></div><div className="today-habit-list">{plannedHabits.slice(0,4).map(h=><span key={h.id} className={completedHabitIds.has(h.id)?'recorded':''}>{completedHabitIds.has(h.id)?'✓':'○'} {h.title}</span>)}</div></>:<p className="today-rhythm-empty">No habits scheduled for today.</p>}
              </div>
            </div>
            <p className="today-rhythm-note">This shows what you've planned and recorded here—not everything happening in your life.</p>
          </div>
          {planningSignals.length>0&&<div className="today-planning-signals"><div className="today-rhythm-label"><CalendarClock size={13}/> PLANNING CHECK</div>{planningSignals.map((signal,i)=><div className="today-planning-signal" key={i}><strong>{signal.title}</strong><span>{signal.detail}</span></div>)}<p>These are prompts to review—not automatic changes. Amstreem has not moved or cancelled anything.</p></div>}
          <section className="today-signal-strip" aria-label="Cross-feature workspace signals">
            <div className="today-signal-strip-head"><span className="kicker">SPATIAL OS · GRAPH PULSE</span><span>Signals from saved workspace data</span></div>
            <div className="today-signal-cards">
              {claims.length ? claims.map(claim=><article className={'today-signal-card signal-'+claim.state} key={claim.id}><span>{claim.state.toUpperCase()}</span><strong>{claim.text}</strong><small>{claim.confidence !== null ? Math.round(claim.confidence*100)+'% recorded confidence · ' : ''}From your saved Intelligence claims</small></article>) : <article className="today-signal-card signal-observed"><span>OBSERVED</span><strong>{schedule.length} saved time blocks</strong><small>No AI claims are attached to this view yet; this is recorded schedule data.</small></article>}
              <article className="today-signal-card signal-suspected"><span>SCHEDULE REVIEW</span><strong>{overlaps.length ? overlaps.length + ' possible schedule overlaps' : 'No visible schedule overlaps'}</strong><small>Planning prompts, not conclusions</small></article>
              <article className="today-signal-card signal-recommended"><span>RECOMMENDED</span><strong>{focusTasks[0]?.title || 'Keep your day open'}</strong><small>{focusTasks.length ? 'Highest-ranked next step from your chosen priorities' : 'No active task is currently ranked'}</small></article>
              {pendingActions.length>0&&<article className="today-signal-card signal-pending"><span>AWAITING APPROVAL</span><strong>{pendingActions.length} prepared action{pendingActions.length===1?'':'s'}</strong><small>{pendingActions[0]?.target_title || 'Open Actions to review'}</small></article>}
            </div>
            {onOpenInsights && <button className="today-cross-feature-link" onClick={onOpenInsights}>Explore cross-feature understanding <ArrowRight size={13}/></button>}
          </section>
          <div className="today-focus">
            <div className="today-focus-title"><div><span className="kicker">YOUR ATTENTION</span><h3>{sectionTitle}</h3></div><span className="today-count">{focusTasks.length} {focusTasks.length === 1 ? 'NEXT STEP' : 'NEXT STEPS'}</span></div>
            {focusTasks.length ? <div className="today-task-list">{focusTasks.map(item => {
              const dueLabel = item.due_date ? item.due_date < today ? 'Overdue · ' + labelDate(item.due_date) : item.due_date === today ? 'Due today' : labelDate(item.due_date) : 'No date set';
              const parent = item.parent_id ? items.find(row => row.id === item.parent_id) : null;
              return <article className="today-task" key={item.id} data-lens-target={item.id} data-lens-parent={item.parent_id || ""} data-lens-kind={item.kind}>
                <button className="today-task-check" onClick={() => void markDone(item)} disabled={item.source_table !== 'amstreem.life_items' && item.source_table !== 'tasks'} title={item.source_table !== 'amstreem.life_items' && item.source_table !== 'tasks' ? 'This item cannot be completed here yet' : undefined} aria-label={`Complete ${item.title}`}><Circle size={17}/></button>
                <div className="today-task-copy"><strong>{item.title}</strong><span>{dueLabel}{parent ? ' · ' + parent.title : ''}</span><small className={"today-life-area area-"+item.kind}>{parent?.title || item.kind.toUpperCase()} · {item.priority.toUpperCase()} PRIORITY</small></div>
                {item.priority === 'high' && <span className="today-priority">HIGH</span>}
                <button className="today-inspect-button" onClick={() => lens.selectTarget(item.id)} aria-label={`Inspect ${item.title} in Context Lens`}>Inspect <ArrowRight size={12}/></button>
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
