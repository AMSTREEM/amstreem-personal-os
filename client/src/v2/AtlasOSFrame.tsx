import { useEffect,useMemo,useState } from 'react';
import { NavLink,Outlet,useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity,Brain,Command,Compass,Focus,Settings2,Sun,Clock3 } from 'lucide-react';
import { api,json } from '../lib/api';
import { useAtlasHabits,useAtlasSettings,useAtlasTasks,todayKey } from './atlasData';
export function AtlasOSFrame(){
 const settings=useAtlasSettings(),tasks=useAtlasTasks(),habits=useAtlasHabits(),navigate=useNavigate();
 const mode=(settings.data?.workspace_mode||'life-planner') as 'life-planner'|'student-os'|'second-brain';
 const setMode=async(next:'life-planner'|'student-os'|'second-brain')=>{await api('/settings',json('PATCH',{workspace_mode:next}));await settings.refetch();};
 const religion=(settings.data?.religion||settings.data?.faith_tradition||'none').toLowerCase();
 const date=todayKey();
 const deen=useQuery({queryKey:['deen',date],queryFn:()=>api<{prayers:{completed:number|boolean}[]}>('/deen/summary?date='+date),enabled:religion==='islam'});
 const faith=useQuery({queryKey:['faith',date],queryFn:()=>api<{completed:number|boolean}[]>('/faith?date='+date),enabled:religion==='christianity'});
 const [now,setNow]=useState(new Date()),[commandOpen,setCommandOpen]=useState(false),[command,setCommand]=useState('');
 useEffect(()=>{const id=window.setInterval(()=>setNow(new Date()),1000);return()=>window.clearInterval(id)},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setCommandOpen(v=>!v)}if(e.key==='Escape')setCommandOpen(false)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[]);
 const pending=(tasks.data||[]).filter(t=>!t.done).length,habitPending=(habits.data||[]).filter(h=>!(h.completed||h.done)).length;
 const faithTotal=religion==='islam'?5:religion==='christianity'?(faith.data||[]).length:0;
 const faithDone=religion==='islam'?(deen.data?.prayers||[]).filter(p=>!!p.completed).length:religion==='christianity'?(faith.data||[]).filter(p=>!!p.completed).length:0;
 const total=(tasks.data||[]).length+(habits.data||[]).length+faithTotal,done=(tasks.data||[]).filter(t=>!!t.done).length+(habits.data||[]).filter(h=>!!(h.completed||h.done)).length+faithDone;
 const momentum=total?Math.round(done/total*100):0;
 const greeting=now.getHours()<12?'Morning Window':now.getHours()<17?'Afternoon Window':'Evening Window';
 const items=[{to:'/residence',label:mode==='student-os'?'Study Desk':mode==='second-brain'?'Knowledge Home':'Today Canvas',icon:Sun},{to:'/focus',label:mode==='student-os'?'Study Focus':'Focus Dial',icon:Focus},{to:'/goals',label:mode==='student-os'?'Learning Horizon':'Constellation',icon:Compass},{to:'/learning-library',label:mode==='life-planner'?'Second Brain':'Knowledge Vault',icon:Brain},...(religion==='islam'?[{to:'/quran',label:'Qur’an',icon:Activity}]:[])];
 const runCommand=()=>{const v=command.trim();if(!v)return;if(/^note:/i.test(v)){navigate('/learning-library?tab=notes&new='+encodeURIComponent(v.replace(/^note:/i,'').trim()))}else if(/^focus:/i.test(v)){navigate('/focus?task='+encodeURIComponent(v.replace(/^focus:/i,'').trim()))}else{navigate('/residence?capture='+encodeURIComponent(v))}setCommand('');setCommandOpen(false)};
 return <div className="atlas-v2-frame" data-workspace-mode={mode}>
  <header className="atlas-v2-telemetry"><span className="atlas-v2-clock"><Clock3 size={13}/>{new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(now)} <small>WAT</small></span><span className="atlas-v2-context"><i/>{greeting} <b>·</b> {pending} priorities left</span><div className="atlas-v2-mode-pill" role="group" aria-label="Workspace mode">{([{id:"life-planner",label:"Life Planner"},{id:"student-os",label:"Student OS"},{id:"second-brain",label:"Second Brain"}] as const).map(item=><button key={item.id} type="button" aria-pressed={mode===item.id} className={mode===item.id?"is-active":""} onClick={()=>void setMode(item.id)}>{item.label}</button>)}</div><span className="atlas-v2-momentum"><Activity size={13}/>{momentum}%</span><button className="atlas-v2-command-trigger" onClick={()=>setCommandOpen(true)}><Command size={13}/> Jarvis <kbd>⌘K</kbd></button><button className="atlas-v2-settings" aria-label="Settings" onClick={()=>navigate('/settings')}><Settings2 size={16}/></button></header>
  <main className="atlas-v2-stage"><Outlet/></main>
  <nav className="atlas-v2-dock" aria-label="Atlas rooms">{items.map(item=>{const Icon=item.icon;return <NavLink key={item.to} to={item.to} className={({isActive})=>'atlas-v2-dock-item'+(isActive?' is-active':'')}><Icon size={19}/><span>{item.label}</span></NavLink>})}</nav>
  {commandOpen&&<div className="atlas-v2-command-scrim" onMouseDown={e=>{if(e.target===e.currentTarget)setCommandOpen(false)}}><form className="atlas-v2-command" onSubmit={e=>{e.preventDefault();runCommand()}}><Command size={18}/><input autoFocus value={command} onChange={e=>setCommand(e.target.value)} placeholder="Ask Jarvis · task, Note:, Focus: …"/><button type="submit">Capture ↵</button><button type="button" className="atlas-v2-close" onClick={()=>setCommandOpen(false)}>Esc</button></form><p>Enter a task · prefix with “Note:” to save an idea · “Focus:” to open the dial</p></div>}
 </div>
}
