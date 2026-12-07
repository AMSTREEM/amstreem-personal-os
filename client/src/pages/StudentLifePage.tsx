import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, BookOpen, CalendarDays, Check, Circle, GraduationCap, Plus, Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AtlasButton, AtlasCard, AtlasEmptyState, AtlasInput, AtlasProgress, AtlasSectionHeading } from '../components/ui/atlas-ui';
import { api, json } from '../lib/api';
import { queryKeys } from '../lib/queryKeys';
import './student-life.css';

type Assignment={id:number;title:string;detail?:string;due_date:string|null;done:number;priority?:number;category?:string};
type Course={id:number;title:string;subject:string;description:string;target_date:string|null;goal_id:number|null;lessons:{id:number;title:string;status:string;study_minutes?:number}[]};
type Session={session_date:string;minutes:number;lesson_id?:number|null;session_kind?:string};

function todayKey(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function dateLabel(value:string|null){if(!value)return 'No deadline';return new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',month:'short',day:'numeric'}).format(new Date(value+'T12:00:00'));}

export function StudentLifePage(){
  const client=useQueryClient();
  const [courseTitle,setCourseTitle]=useState('');
  const [subject,setSubject]=useState('');
  const [assignmentTitle,setAssignmentTitle]=useState('');
  const [assignmentDate,setAssignmentDate]=useState('');
  const today=todayKey();
  const tasksQ=useQuery({queryKey:queryKeys.tasks,queryFn:()=>api<Assignment[]>('/tasks')});
  const coursesQ=useQuery({queryKey:['learning-paths'],queryFn:()=>api<Course[]>('/learning/paths')});
  const sessionsQ=useQuery({queryKey:queryKeys.sessions,queryFn:()=>api<Session[]>('/sessions')});
  const courses=(coursesQ.data||[]).filter(course=>!!course.subject||course.description==='Academic course');
  const assignments=(tasksQ.data||[]).filter(task=>task.category==='Academic').sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'));
  const openAssignments=assignments.filter(task=>!task.done);
  const completed=assignments.filter(task=>!!task.done).length;
  const studyMinutes=(sessionsQ.data||[]).filter(session=>session.lesson_id&&session.session_kind!=='break'&&session.session_date<=today&&session.session_date>=(()=>{const d=new Date(today+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos'}).format(d);})()).reduce((sum,session)=>sum+(Number(session.minutes)||0),0);
  const loading=tasksQ.isLoading||coursesQ.isLoading||sessionsQ.isLoading;
  const error=tasksQ.isError||coursesQ.isError||sessionsQ.isError;
  const createCourse=useMutation({mutationFn:()=>api('/learning/paths',json('POST',{title:courseTitle.trim(),subject:subject.trim(),description:'Academic course'})),onSuccess:()=>{setCourseTitle('');setSubject('');void client.invalidateQueries({queryKey:['learning-paths']});}});
  const createAssignment=useMutation({mutationFn:()=>api('/tasks',json('POST',{title:assignmentTitle.trim(),category:'Academic',due_date:assignmentDate||null,priority:2})),onSuccess:()=>{setAssignmentTitle('');setAssignmentDate('');void client.invalidateQueries({queryKey:queryKeys.tasks});}});
  const toggle=useMutation({mutationFn:(task:Assignment)=>api('/tasks/'+task.id,json('PATCH',{done:!task.done})),onSuccess:()=>void client.invalidateQueries({queryKey:queryKeys.tasks})});
  const upcoming=useMemo(()=>openAssignments.filter(task=>!task.due_date||task.due_date>=today).slice(0,6),[openAssignments,today]);
  function submitAssignment(event:FormEvent){event.preventDefault();if(assignmentTitle.trim()&&!createAssignment.isPending)createAssignment.mutate();}
  function submitCourse(event:FormEvent){event.preventDefault();if(courseTitle.trim()&&!createCourse.isPending)createCourse.mutate();}
  return <div className="a-student">
    <header className="a-student__header"><div><span className="a-student__eyebrow"><GraduationCap size={14}/> STUDENT LIFE / LEARNING & DELIVERY</span><h1>Make your studies <em>move forward.</em></h1><p>Keep courses, assignments and focused study in one connected workspace.</p></div><Link to="/learning-library">Open learning library <ArrowRight size={14}/></Link></header>
    {error&&<div className="a-student__error" role="alert">Some academic information could not be loaded. Refresh to try again.</div>}
    <section className="a-student__metrics" aria-label="Academic overview">
      <div><span>COURSES</span><strong>{loading?'—':courses.length}</strong><small>Learning paths in progress</small></div>
      <div><span>OPEN ASSIGNMENTS</span><strong>{loading?'—':openAssignments.length}</strong><small>Academic actions remaining</small></div>
      <div><span>COMPLETED</span><strong>{loading?'—':completed}</strong><small>Assignments finished</small></div>
      <div><span>STUDY FOCUS</span><strong>{loading?'—':studyMinutes+'m'}</strong><small>Recorded this week</small></div>
    </section>
    <div className="a-student__columns">
      <AtlasCard padding="lg">
        <AtlasSectionHeading eyebrow="DEADLINES & DELIVERY" title="Assignments" description="Academic tasks stay in the same task system as the rest of your life."/>
        <form className="a-student__capture" onSubmit={submitAssignment}><AtlasInput aria-label="Assignment title" placeholder="Add an assignment…" value={assignmentTitle} onChange={event=>setAssignmentTitle(event.target.value)} maxLength={180}/><AtlasInput aria-label="Assignment deadline" type="date" value={assignmentDate} onChange={event=>setAssignmentDate(event.target.value)}/><AtlasButton type="submit" size="sm" disabled={!assignmentTitle.trim()||createAssignment.isPending} leading={<Plus size={14}/>}>Add</AtlasButton></form>
        {createAssignment.isError&&<p className="a-student__error" role="alert">{createAssignment.error.message}</p>}
        {loading?<div className="a-student__loading"><i/><i/><i/></div>:upcoming.length?<div className="a-student__assignment-list">{upcoming.map(task=><article key={task.id} className="a-student__assignment"><button type="button" onClick={()=>toggle.mutate(task)} disabled={toggle.isPending} aria-label={task.done?'Reopen '+task.title:'Complete '+task.title}>{task.done?<Check size={15}/>:<Circle size={17}/>}</button><span><strong>{task.title}</strong><small>{task.detail||'Academic assignment'}</small></span><time>{task.due_date?dateLabel(task.due_date):'Anytime'}</time></article>)}</div>:<AtlasEmptyState title="No academic deadlines waiting." description="Add an assignment when you have something to submit."/>}
        {toggle.isError&&<p className="a-student__error" role="alert">{toggle.error.message}</p>}
        <Link className="a-student__text-link" to="/actions">View all actions <ArrowRight size={14}/></Link>
      </AtlasCard>
      <AtlasCard padding="lg">
        <AtlasSectionHeading eyebrow="YOUR COURSE REGISTER" title="Courses" description="A course is a learning path, so lessons and study records stay connected."/>
        <details className="a-student__add-course"><summary><Plus size={14}/> Add course</summary><form onSubmit={submitCourse}><AtlasInput label="Course name" value={courseTitle} onChange={event=>setCourseTitle(event.target.value)} placeholder="e.g. Computer Science" required/><AtlasInput label="Subject / code" value={subject} onChange={event=>setSubject(event.target.value)} placeholder="e.g. CSC 1302"/><AtlasButton type="submit" size="sm" disabled={!courseTitle.trim()||createCourse.isPending}>Create course</AtlasButton></form></details>
        {createCourse.isError&&<p className="a-student__error" role="alert">{createCourse.error.message}</p>}
        {loading?<div className="a-student__loading"><i/><i/></div>:courses.length?<div className="a-student__course-list">{courses.map(course=>{const done=course.lessons.filter(lesson=>lesson.status==='Completed').length;const progress=course.lessons.length?Math.round(done/course.lessons.length*100):0;return <article className="a-student__course" key={course.id}><div><span>{course.subject||'COURSE'}</span><strong>{course.title}</strong><small>{done}/{course.lessons.length} lessons completed</small></div><AtlasProgress value={progress} label={progress+'%'}/></article>;})}</div>:<AtlasEmptyState title="Your courses will appear here." description="Create a course to organise its lessons and study sessions."/>}
        <Link className="a-student__text-link" to="/learning-library"><BookOpen size={14}/> Open lessons & resources <ArrowRight size={14}/></Link>
      </AtlasCard>
    </div>
    <footer className="a-student__footer"><CalendarDays size={17}/><span><strong>Your academic calendar</strong><small>Deadlines and commitments also appear in your main calendar.</small></span><Link to="/calendar">Open calendar <ArrowRight size={13}/></Link></footer>
    <div className="a-student__footnote"><Timer size={13}/> Study focus sessions are recorded against the lesson they support.</div>
  </div>;
}
