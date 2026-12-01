import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Clock3, Focus, Plus, Sparkles, Target } from 'lucide-react';
import { api, json } from '../lib/api';
import { todayKey, useAtlasHabits, useAtlasSettings, useAtlasTasks, type AtlasTask, type AtlasHabit } from '../v2/atlasData';
import { UnifiedWorkPanel } from '../v2/UnifiedWorkPanel';
import { HabitMasteryPanel } from '../v2/HabitMasteryPanel';
import { ExpenseInstrument } from '../v2/ExpenseInstrument';
import { FlashcardStudio } from '../v2/FlashcardStudio';
import { StudentWorkspace } from '../v2/StudentWorkspace';
import { SecondBrainVault } from '../v2/SecondBrainVault';
import { EvolutionInstrument } from '../v2/EvolutionInstrument';
import { StudentCommandWorkspace, SecondBrainCommandWorkspace, KnowledgeConstellation } from './ModeDashboards';

type Prayer = { prayer: string; completed: number | boolean };
type FaithItem = { activity: string; completed: number | boolean };
function LifePlannerCommandPage() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const settings = useAtlasSettings();
  const tasks = useAtlasTasks();
  const habits = useAtlasHabits();
  const date = todayKey();
  const religion = (settings.data?.religion || settings.data?.faith_tradition || 'none').toLowerCase();
  const deen = useQuery({ queryKey: ['deen', date], queryFn: () => api<{prayers: Prayer[]}>('/deen/summary?date=' + date), enabled: religion === 'islam' });
  const faith = useQuery({ queryKey: ['faith', date], queryFn: () => api<FaithItem[]>('/faith?date=' + date), enabled: religion === 'christianity' });
  const [draft, setDraft] = useState('');
  const [spark, setSpark] = useState(false);
  const burst = () => { setSpark(true); window.setTimeout(() => setSpark(false), 680); };
  const shareDailyProof = async () => { const canvas=document.createElement('canvas'); canvas.width=1080; canvas.height=640; const ctx=canvas.getContext('2d'); if(!ctx)return; ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()||'#09090B'; ctx.fillRect(0,0,1080,640); ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#C8B282'; ctx.font='600 22px Inter, sans-serif'; ctx.fillText('AMSTREEM ATLAS · DAILY PROOF',64,78); ctx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--text').trim()||'#F4F4F6'; ctx.font='600 54px Inter, sans-serif'; ctx.fillText('A day of deliberate progress.',64,164); ctx.font='500 18px Inter, sans-serif'; ctx.fillStyle='#A1A1AA'; ctx.fillText(date+' · '+complete+' of '+total+' signals aligned',64,214); [['ALIGNMENT',progress+'%'],['TASKS',String((tasks.data||[]).filter(t=>!!t.done).length)],['HABITS',String((habits.data||[]).filter(h=>!!(h.completed||h.done)).length)],['RHYTHM',String(rhythm.filter(x=>!!x.completed).length)]].forEach((v,i)=>{const x=64+i*245;ctx.fillStyle='#18181D';ctx.fillRect(x,290,210,150);ctx.fillStyle='#A1A1AA';ctx.font='600 14px monospace';ctx.fillText(v[0],x+18,325);ctx.fillStyle='#F4F4F6';ctx.font='600 42px monospace';ctx.fillText(v[1],x+18,388)});ctx.fillStyle='#A1A1AA';ctx.font='16px Inter,sans-serif';ctx.fillText('Quiet consistency. Unreasonable standards.',64,570); canvas.toBlob(async blob=>{if(!blob)return;const file=new File([blob],'atlas-daily-proof.png',{type:'image/png'});try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'My Atlas daily proof'});else{const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='atlas-daily-proof.png';link.click();URL.revokeObjectURL(link.href)}}catch{}},'image/png'); };
  const taskRows = (tasks.data || []).filter(task => !task.done && !task.parent_task_id).slice(0, 5);
  const total = (tasks.data || []).filter(task => !task.parent_task_id).length + (habits.data || []).length + (religion === 'islam' ? 5 : religion === 'christianity' ? (faith.data || []).length : 0);
  const complete = (tasks.data || []).filter(task => !task.parent_task_id && !!task.done).length + (habits.data || []).filter(habit => !!(habit.completed || habit.done)).length + (religion === 'islam' ? (deen.data?.prayers || []).filter(item => !!item.completed).length : religion === 'christianity' ? (faith.data || []).filter(item => !!item.completed).length : 0);
  const progress = total ? Math.round(complete / total * 100) : 0;
  const add = useMutation({ mutationFn: () => api('/tasks', json('POST', { title: draft.trim(), category: 'Personal', due_date: date, priority: 1 })), onSuccess: () => { setDraft(''); client.invalidateQueries({ queryKey: ['tasks'] }); } });
  const toggle = useMutation({ mutationFn: (task: AtlasTask) => api('/tasks/' + task.id, json('PATCH', { done: !task.done })), onSuccess: () => { burst(); client.invalidateQueries({ queryKey: ['tasks'] }); } });
  const habitToggle = useMutation({ mutationFn: (habit: AtlasHabit) => api('/habits/' + habit.id + '/toggle', json('POST', { date })), onSuccess: () => { burst(); client.invalidateQueries({ queryKey: ['habits'] }); } });
  const prayerToggle = useMutation({ mutationFn: (item: Prayer) => api('/deen/prayer', json('PATCH', { date, prayer: item.prayer, completed: !item.completed })), onSuccess: () => { burst(); client.invalidateQueries({ queryKey: ['deen', date] }); } });
  const faithToggle = useMutation({ mutationFn: (item: FaithItem) => api('/faith', json('PATCH', { date, activity: item.activity, completed: !item.completed })), onSuccess: () => { burst(); client.invalidateQueries({ queryKey: ['faith', date] }); } });
  const hour = new Date().getHours();
  const period = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const rhythm = religion === 'islam' ? (deen.data?.prayers || []) : religion === 'christianity' ? (faith.data || []) : [];
  const focusLabel = settings.data?.north_star || 'Make meaningful progress';
  return <div className="atlas-v3-page">
    <header className="atlas-v3-page-heading"><div><span className="atlas-v3-eyebrow">COMMAND / {date}</span><h1>Your day, <em>with intention.</em></h1><p>A clear view of what matters now. One deliberate action at a time.</p></div><button className="atlas-v3-primary" onClick={() => navigate('/focus')}><Focus size={16}/> Enter focus <ArrowRight size={15}/></button></header>
    <section className="atlas-v3-command-overview">
      <article className="atlas-v3-card atlas-v3-orbit-card"><div className="atlas-v3-card-heading"><div><span className="atlas-v3-eyebrow">DAILY ALIGNMENT</span><h2>Momentum</h2></div><button className="evo-button" onClick={()=>void shareDailyProof()} title="Share daily proof card"><Sparkles size={14}/> Share daily proof</button></div><div className="atlas-v3-orbit-wrap"><span className={'atlas-v3-spark-burst'+(spark?' is-active':'')}/><svg viewBox="0 0 180 180" role="img" aria-label={'Daily completion ' + progress + ' percent'}><circle cx="90" cy="90" r="72" className="atlas-v3-orbit-track"/><circle cx="90" cy="90" r="72" className="atlas-v3-orbit-value" style={{strokeDasharray: String(progress * 4.524) + ' 452.4'}}/></svg><div><strong className="atlas-v3-odometer">{progress}<small>%</small></strong><span>{complete} of {total} signals</span></div></div><div className="atlas-v3-orbit-foot"><span><i/> {taskRows.length} priorities open</span><span>{focusLabel}</span></div></article>
      <article className="atlas-v3-card atlas-v3-priorities"><div className="atlas-v3-card-heading"><div><span className="atlas-v3-eyebrow">NEXT ACTIONS</span><h2>Today's priorities</h2></div><button className="atlas-v3-text-link" onClick={() => navigate('/database')}>Open database <ArrowRight size={14}/></button></div><form className="atlas-v3-quick-add" onSubmit={event => { event.preventDefault(); if (draft.trim()) add.mutate(); }}><Plus size={17}/><input value={draft} onChange={event => setDraft(event.target.value)} placeholder="Add a priority…"/><button disabled={!draft.trim()} aria-label="Add priority"><ArrowRight size={16}/></button></form><div className="atlas-v3-task-list">{taskRows.map(task => <div className="atlas-v3-task-row" key={task.id}><button className="atlas-v3-check" onClick={() => toggle.mutate(task)} aria-label={'Complete ' + task.title}><Check size={14}/></button><span>{task.title}</span><small>{task.due_date || 'No due date'}</small></div>)}{!taskRows.length && <p className="atlas-v3-empty">Your priority list is clear. Capture the next meaningful action.</p>}</div></article>
    </section>
    <section className="atlas-v3-lower-grid">
      <article className="atlas-v3-card"><div className="atlas-v3-card-heading"><div><span className="atlas-v3-eyebrow">DAILY RHYTHM</span><h2>{period.charAt(0).toUpperCase() + period.slice(1)} rhythm</h2></div><Clock3 size={18}/></div>
        {religion === 'islam' && <div className="atlas-v3-rhythm-list">{(deen.data?.prayers || []).map(item => <button key={item.prayer} className={item.completed ? 'is-complete' : ''} onClick={() => prayerToggle.mutate(item)}><span className="atlas-v3-check"><Check size={13}/></span><b>{item.prayer}</b><small>{item.completed ? 'Completed' : 'Pending'}</small></button>)}</div>}
        {religion === 'christianity' && <div className="atlas-v3-rhythm-list">{(faith.data || []).map(item => <button key={item.activity} className={item.completed ? 'is-complete' : ''} onClick={() => faithToggle.mutate(item)}><span className="atlas-v3-check"><Check size={13}/></span><b>{item.activity}</b><small>{item.completed ? 'Completed' : 'Pending'}</small></button>)}</div>}
        {religion !== 'islam' && religion !== 'christianity' && <div className="atlas-v3-rhythm-empty"><Sparkles size={18}/><p>Your daily rhythm is yours to define. Choose a meaningful practice and make space for it.</p></div>}
      </article>
      <article className="atlas-v3-card"><div className="atlas-v3-card-heading"><div><span className="atlas-v3-eyebrow">HABIT MOMENTUM</span><h2>Small actions, repeated</h2></div><button className="atlas-v3-text-link" onClick={() => navigate('/habits-spend')}>View habits <ArrowRight size={14}/></button></div><div className="atlas-v3-habit-list">{(habits.data || []).slice(0, 5).map(habit => <button key={habit.id} className={(habit.completed || habit.done) ? 'is-complete' : ''} onClick={() => habitToggle.mutate(habit)}><span className="atlas-v3-check"><Check size={13}/></span><b>{habit.title || habit.name}</b><small>{habit.streak || 0} day streak</small></button>)}{!(habits.data || []).length && <p className="atlas-v3-empty">Your habit system will appear here when you add a habit.</p>}</div></article>
    </section>
    <footer className="atlas-v3-command-footer"><span><Target size={15}/> Quiet consistency. Unreasonable standards.</span><span>{complete} actions aligned today</span></footer>
  </div>;
}
export function CommandPage() { const settings = useAtlasSettings(); const mode = (settings.data?.workspace_mode || 'life-planner').toLowerCase(); return mode === 'student-os' ? <StudentCommandWorkspace/> : mode === 'second-brain' ? <SecondBrainCommandWorkspace/> : <LifePlannerCommandPage/>; }
export function DatabasePage() { return <div className="atlas-v3-page"><header className="atlas-v3-page-heading"><div><span className="atlas-v3-eyebrow">DATABASE / SHARED WORKSPACE</span><h1>Everything, <em>in motion.</em></h1><p>One connected system for tasks, projects and calendar commitments.</p></div></header><UnifiedWorkPanel/></div>; }
export function HabitsSpendPage() { return <div className="atlas-v3-page"><header className="atlas-v3-page-heading"><div><span className="atlas-v3-eyebrow">HABITS & SPEND / PERSONAL SYSTEMS</span><h1>Build what <em>compounds.</em></h1><p>Strengthen the habits you want. Put friction between you and the ones you are leaving behind.</p></div></header><div className="atlas-v3-module-stack"><HabitMasteryPanel/><ExpenseInstrument/></div></div>; }
export function BrainStudyPage() {
  const settings = useAtlasSettings();
  const mode = (settings.data?.workspace_mode || 'life-planner').toLowerCase();
  return <div className="atlas-v3-page"><header className="atlas-v3-page-heading"><div><span className="atlas-v3-eyebrow">BRAIN & STUDY / KNOWLEDGE WORKSPACE</span><h1>Capture. Connect. <em>Remember.</em></h1><p>Turn information into understanding, and understanding into useful action.</p></div></header><div className="atlas-v3-module-stack">{mode === 'student-os' ? <><StudentWorkspace/><FlashcardStudio/></> : <><KnowledgeConstellation/><SecondBrainVault/></>}</div></div>;
}
export function EvolutionPage() { return <div className="atlas-v3-page"><header className="atlas-v3-page-heading"><div><span className="atlas-v3-eyebrow">EVOLUTION / 365-DAY RECORD</span><h1>Progress, <em>made visible.</em></h1><p>A living record built from what you actually do. No invented history, no vanity metrics.</p></div></header><EvolutionInstrument/></div>; }
