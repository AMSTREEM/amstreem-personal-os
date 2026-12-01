import { useEffect,useMemo,useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api,json } from '../lib/api';
import { useAtlasTasks,AtlasTask } from './atlasData';
import { Pause,Play,RotateCcw,Timer } from 'lucide-react';
export function FocusCockpit(){
 const tasks=useAtlasTasks(),client=useQueryClient(),[params]=useSearchParams();
 const [minutes,setMinutes]=useState(45),[remaining,setRemaining]=useState(2700),[running,setRunning]=useState(false),[taskId,setTaskId]=useState(params.get('task')||''),[focus,setFocus]=useState('Deep, deliberate work');
 const sessions=useQuery({queryKey:['sessions'],queryFn:()=>api<any[]>('/sessions')});
 useEffect(()=>{if(!running)return;const id=window.setInterval(()=>setRemaining(v=>{if(v<=1){setRunning(false);return 0}return v-1}),1000);return()=>window.clearInterval(id)},[running]);
 useEffect(()=>{if(!taskId||!tasks.data?.length||/^\\d+$/.test(taskId))return;const match=tasks.data.find(t=>t.title.toLowerCase()===taskId.toLowerCase());if(match)setTaskId(String(match.id));},[taskId,tasks.data]);
 const selected=(tasks.data||[]).find(t=>String(t.id)===taskId);
 const save=useMutation({mutationFn:()=>api('/sessions',json('POST',{minutes:Math.max(1,Math.round((minutes*60-remaining)/60)),focus:focus.trim()||'Deep work',task_id:selected?.id||null,project_id:selected?.project_id||null,session_kind:'focus',session_key:'atlas-v2-'+Date.now(),distractions:[]})),onSuccess:()=>{client.invalidateQueries({queryKey:['sessions']});client.invalidateQueries({queryKey:['tasks']});setRemaining(minutes*60)}});
 const setDial=(value:number)=>{const next=Math.max(5,Math.min(120,Math.round(value/5)*5));setMinutes(next);setRemaining(next*60)};
 const angle=useMemo(()=>minutes/120*360,[minutes]),ticks=Array.from({length:60},(_,i)=>i);
 const point=(r:number,a:number)=>({x:160+Math.sin(a*Math.PI/180)*r,y:160-Math.cos(a*Math.PI/180)*r});
 const pointer=(e:React.PointerEvent<SVGSVGElement>)=>{const rect=e.currentTarget.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;let a=(Math.atan2(x,-y)*180/Math.PI+360)%360;setDial(Math.max(5,Math.round(a/3)));};
 return <section className="atlas-v2-focus"><span className="atlas-v2-kicker">FOCUS / MECHANICAL CHRONOMETER</span><h1>Enter the work.</h1><p className="atlas-v2-focus-sub">A single protected interval. Nothing else asks for your attention.</p>
  <div className={'atlas-v2-dial-wrap'+(running?' is-running':'')}><div className="atlas-v2-sonar sonar-one"/><div className="atlas-v2-sonar sonar-two"/><svg className="atlas-v2-dial" viewBox="0 0 320 320" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pointer(e)}} onPointerMove={e=>{if(e.buttons===1)pointer(e)}} role="slider" aria-label="Focus duration" aria-valuemin={5} aria-valuemax={120} aria-valuenow={minutes}><circle cx="160" cy="160" r="143" className="atlas-v2-dial-track"/>{ticks.map(i=>{const a=i*6,p1=point(i%5===0?128:133,a),p2=point(142,a);return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} className={i*2<minutes?'is-lit':''}/>})}<circle cx="160" cy="160" r="116" className="atlas-v2-dial-inner"/><path d={Array.from({length:Math.max(1,Math.round(minutes/2))},(_,i)=>{const p=point(143,i*3);return (i?'L':'M')+p.x+' '+p.y}).join(' ')} className="atlas-v2-dial-progress"/><circle {...point(143,angle)} r="10" className="atlas-v2-dial-thumb"/><text x="160" y="135" textAnchor="middle" className="atlas-v2-dial-caption">{running?'REMAINING':'DURATION'}</text><text x="160" y="185" textAnchor="middle" className="atlas-v2-dial-value">{running?Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'):minutes+'m'}</text><text x="160" y="207" textAnchor="middle" className="atlas-v2-dial-unit">TURN TO CALIBRATE</text></svg></div>
  <div className="atlas-v2-presets">{[25,45,60].map(n=><button key={n} className={minutes===n?'is-active':''} onClick={()=>setDial(n)} disabled={running}>{n} min</button>)}</div>
  <label className="atlas-v2-focus-label">PINNED TASK<select value={taskId} onChange={e=>setTaskId(e.target.value)} disabled={running}><option value="">Unlinked deep work</option>{(tasks.data||[]).filter(t=>!t.done&&!t.parent_task_id).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
  <input className="atlas-v2-focus-title" value={focus} onChange={e=>setFocus(e.target.value)} aria-label="Focus intention"/>
  <div className="atlas-v2-focus-controls"><button className="atlas-v2-primary" onClick={()=>{if(running)setRunning(false);else{if(remaining===0)setRemaining(minutes*60);setRunning(true)}}}>{running?<Pause/>:<Play/>}{running?'Pause':'Begin focus'}</button><button onClick={()=>{setRunning(false);setRemaining(minutes*60)}}><RotateCcw size={16}/> Reset</button>{!running&&remaining<minutes*60&&<button onClick={()=>save.mutate()} disabled={save.isPending}><Timer size={16}/> Save session</button>}</div>
  <div className="atlas-v2-focus-foot"><span>{sessions.data?.length||0} recorded sessions</span><span>{selected?'Linked to '+selected.title:'A quiet space for one thing'}</span></div>
 </section>
}
