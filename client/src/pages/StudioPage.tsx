import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BriefcaseBusiness, Check, Circle, FolderKanban, Plus, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AtlasBadge, AtlasButton, AtlasCard, AtlasEmptyState, AtlasInput, AtlasProgress, AtlasSectionHeading } from '../components/ui/atlas-ui';
import { api, json } from '../lib/api';
import { queryKeys } from '../lib/queryKeys';
import './studio.css';

type Goal={id:number;title:string;detail?:string;category:string;status:string;target_date:string|null};
type Project={id:number;title:string;description:string;status:string;target_date:string|null;goal_id:number|null;goal_title?:string|null;open_tasks:number;task_count:number;completed_tasks:number;progress_pct:number};
type Task={id:number;title:string;done:number;project_id:number|null;goal_id:number|null;category:string;due_date:string|null};

function todayKey(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}

export function StudioPage(){
  const client=useQueryClient();
  const [goalTitle,setGoalTitle]=useState('');
  const [goalDetail,setGoalDetail]=useState('');
  const [projectTitle,setProjectTitle]=useState('');
  const [projectGoal,setProjectGoal]=useState('');
  const [projectDate,setProjectDate]=useState('');
  const [actionTitle,setActionTitle]=useState('');
  const [actionProject,setActionProject]=useState('');
  const goalsQ=useQuery({queryKey:queryKeys.goals,queryFn:()=>api<Goal[]>('/goals')});
  const projectsQ=useQuery({queryKey:['projects'],queryFn:()=>api<Project[]>('/projects')});
  const tasksQ=useQuery({queryKey:queryKeys.tasks,queryFn:()=>api<Task[]>('/tasks')});
  const goals=(goalsQ.data||[]).filter(goal=>goal.category.toLowerCase()==='business'&&goal.status!=='archived');
  const goalIds=new Set(goals.map(goal=>goal.id));
  const projects=(projectsQ.data||[]).filter(project=>project.goal_id!==null&&goalIds.has(project.goal_id));
  const projectIds=new Set(projects.map(project=>project.id));
  const actions=(tasksQ.data||[]).filter(task=>task.category==='Business'||(task.project_id!==null&&projectIds.has(task.project_id))||(task.goal_id!==null&&goalIds.has(task.goal_id)));
  const openActions=actions.filter(task=>!task.done);
  const loading=goalsQ.isLoading||projectsQ.isLoading||tasksQ.isLoading;
  const error=goalsQ.isError||projectsQ.isError||tasksQ.isError;
  const createGoal=useMutation({mutationFn:()=>api('/goals',json('POST',{title:goalTitle.trim(),detail:goalDetail.trim(),category:'Business',horizon:'long-term'})),onSuccess:()=>{setGoalTitle('');setGoalDetail('');void client.invalidateQueries({queryKey:queryKeys.goals});}});
  const createProject=useMutation({mutationFn:()=>api('/projects',json('POST',{title:projectTitle.trim(),goal_id:projectGoal?Number(projectGoal):null,target_date:projectDate||null})),onSuccess:()=>{setProjectTitle('');setProjectGoal('');setProjectDate('');void client.invalidateQueries({queryKey:['projects']});}});
  const createAction=useMutation({mutationFn:()=>api('/tasks',json('POST',{title:actionTitle.trim(),category:'Business',project_id:actionProject?Number(actionProject):null,priority:2})),onSuccess:()=>{setActionTitle('');void client.invalidateQueries({queryKey:queryKeys.tasks});}});
  const toggle=useMutation({mutationFn:(task:Task)=>api('/tasks/'+task.id,json('PATCH',{done:!task.done})),onSuccess:()=>void client.invalidateQueries({queryKey:queryKeys.tasks})});
  const dueSoon=useMemo(()=>openActions.filter(task=>task.due_date&&task.due_date>=todayKey()).length,[openActions]);
  function submitGoal(event:FormEvent){event.preventDefault();if(goalTitle.trim()&&!createGoal.isPending)createGoal.mutate();}
  function submitProject(event:FormEvent){event.preventDefault();if(projectTitle.trim()&&!createProject.isPending)createProject.mutate();}
  function submitAction(event:FormEvent){event.preventDefault();if(actionTitle.trim()&&!createAction.isPending)createAction.mutate();}
  return <div className="a-studio">
    <header className="a-studio__header"><div><span className="a-studio__eyebrow"><BriefcaseBusiness size={14}/> STUDIO / BUSINESS BUILDING</span><h1>Build your work <em>with intention.</em></h1><p>A private operating space for the agency and ventures you're building—goals, projects and next actions connected in one place.</p></div><AtlasBadge tone="accent">Personal workspace</AtlasBadge></header>
    {error&&<div className="a-studio__error" role="alert">Some studio information could not be loaded. Refresh to try again.</div>}
    <section className="a-studio__metrics" aria-label="Studio overview"><div><span>BUSINESS GOALS</span><strong>{loading?'—':goals.length}</strong></div><div><span>ACTIVE PROJECTS</span><strong>{loading?'—':projects.filter(p=>p.status==='active').length}</strong></div><div><span>OPEN ACTIONS</span><strong>{loading?'—':openActions.length}</strong></div><div><span>UPCOMING DATES</span><strong>{loading?'—':dueSoon}</strong></div></section>
    <div className="a-studio__grid">
      <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="YOUR DIRECTION" title="Business goals" description="Define the outcomes your work should serve."/>
        <details className="a-studio__disclosure"><summary><Plus size={14}/> Add a business goal</summary><form onSubmit={submitGoal}><AtlasInput label="Outcome" value={goalTitle} onChange={event=>setGoalTitle(event.target.value)} placeholder="What are you building towards?" required/><label className="a-studio__field">Why it matters<textarea value={goalDetail} onChange={event=>setGoalDetail(event.target.value)} placeholder="Add the context behind this direction."/></label><AtlasButton type="submit" size="sm" disabled={!goalTitle.trim()||createGoal.isPending}>Create goal</AtlasButton></form></details>
        {createGoal.isError&&<p className="a-studio__error" role="alert">{createGoal.error.message}</p>}
        {loading?<div className="a-studio__loading"><i/><i/></div>:goals.length?goals.map(goal=><article className="a-studio__goal" key={goal.id}><div><span>{goal.status.toUpperCase()}</span><strong>{goal.title}</strong><small>{goal.detail||'Business direction'}</small></div><Target size={16}/></article>):<AtlasEmptyState title="No business direction yet." description="Add a goal for the kind of work or agency you want to build."/>}
        <Link className="a-studio__link" to="/goals">View all goals <ArrowRight size={14}/></Link>
      </AtlasCard>
      <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="BUILD & DELIVER" title="Projects" description="Connect each project to the business goal it advances."/>
        <details className="a-studio__disclosure"><summary><Plus size={14}/> Add a project</summary><form onSubmit={submitProject}><AtlasInput label="Project name" value={projectTitle} onChange={event=>setProjectTitle(event.target.value)} placeholder="What are you working on?" required/><label className="a-studio__field">Related goal<select required value={projectGoal} onChange={event=>setProjectGoal(event.target.value)}><option value="">Choose a business goal</option>{goals.map(goal=><option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label><AtlasInput label="Target date" type="date" value={projectDate} onChange={event=>setProjectDate(event.target.value)}/><AtlasButton type="submit" size="sm" disabled={!projectTitle.trim()||!projectGoal||createProject.isPending}>Create project</AtlasButton></form></details>
        {createProject.isError&&<p className="a-studio__error" role="alert">{createProject.error.message}</p>}
        {loading?<div className="a-studio__loading"><i/><i/></div>:projects.length?<div className="a-studio__projects">{projects.map(project=><article key={project.id} className="a-studio__project"><div className="a-studio__project-top"><AtlasBadge tone={project.status==='completed'?'success':'neutral'}>{project.status}</AtlasBadge><small>{project.target_date||'No target'}</small></div><strong>{project.title}</strong><span>{project.goal_title||'Business project'}</span><AtlasProgress value={project.progress_pct||0} label={(project.progress_pct||0)+'% of linked actions complete'}/></article>)}</div>:<AtlasEmptyState title="No connected projects." description="Create a project and connect it to a business goal to give the work a clear direction."/>}
        <Link className="a-studio__link" to="/goals#projects-workspace"><FolderKanban size={14}/> Manage all projects <ArrowRight size={14}/></Link>
      </AtlasCard>
    </div>
    <AtlasCard padding="lg"><AtlasSectionHeading eyebrow="EXECUTION" title="Next actions" description="Keep business tasks inside the same task system as your personal work."/>
      <form className="a-studio__action-form" onSubmit={submitAction}><AtlasInput aria-label="Business action" value={actionTitle} onChange={event=>setActionTitle(event.target.value)} placeholder="Capture the next business action…"/><select value={actionProject} onChange={event=>setActionProject(event.target.value)} aria-label="Related project"><option value="">No project</option>{projects.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}</select><AtlasButton type="submit" size="sm" disabled={!actionTitle.trim()||createAction.isPending} leading={<Plus size={14}/>}>Add action</AtlasButton></form>
      {createAction.isError&&<p className="a-studio__error" role="alert">{createAction.error.message}</p>}
      {loading?<div className="a-studio__loading"><i/><i/></div>:openActions.length?<div className="a-studio__actions">{openActions.slice(0,6).map(task=><article key={task.id}><button type="button" onClick={()=>toggle.mutate(task)} disabled={toggle.isPending} aria-label={'Complete '+task.title}><Circle size={17}/></button><span>{task.title}</span><small>{projects.find(p=>p.id===task.project_id)?.title||'Business action'}</small></article>)}</div>:<AtlasEmptyState title="No open business actions." description="Add the next small step when there's work to move forward."/>}
      <Link className="a-studio__link" to="/actions">Open execution workspace <ArrowRight size={14}/></Link>
    </AtlasCard>
    <footer className="a-studio__note">This is a personal studio, not a team CRM. Your projects and actions remain part of your private Atlas workspace.</footer>
  </div>;
}
