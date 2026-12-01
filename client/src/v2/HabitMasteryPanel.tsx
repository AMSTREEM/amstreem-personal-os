import { useMemo,useState } from 'react';
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { api,json } from '../lib/api';
import { todayKey,useAtlasHabits,useAtlasSettings } from './atlasData';
import { Check,Plus,Shield,Activity } from 'lucide-react';
type Tracker={id:number;name:string;symbol:string;start_date:string;last_slip?:string|null;streak?:number};
type Log={id:number;tracker_id:number;log_date:string;outcome:'clean'|'slip';tracker_name:string};
const dayDiff=(from:string,to:string)=>Math.max(0,Math.floor((new Date(to+'T12:00:00Z').getTime()-new Date(from+'T12:00:00Z').getTime())/86400000));
export function HabitMasteryPanel({variant='all'}:{variant?:'all'|'eliminate'}){
 const client=useQueryClient(),date=todayKey(),habits=useAtlasHabits(),settings=useAtlasSettings();
 const control=useQuery({queryKey:['self-control',date],queryFn:()=>api<{summary:Tracker[];logs:Log[]}>('/self-control?date='+date)});
 const [goodName,setGoodName]=useState(''),[badName,setBadName]=useState('');
 const counts=useMemo(()=>{try{return JSON.parse(settings.data?.resisted_urge_counts||'{}') as Record<string,number>}catch{return {}}},[settings.data?.resisted_urge_counts]);
 const createGood=useMutation({mutationFn:()=>api('/habits',json('POST',{title:goodName.trim()})),onSuccess:()=>{setGoodName('');client.invalidateQueries({queryKey:['habits']})}});
 const toggleGood=useMutation({mutationFn:(id:number)=>api('/habits/'+id+'/toggle',json('POST',{date})),onSuccess:()=>client.invalidateQueries({queryKey:['habits']})});
 const createShield=useMutation({mutationFn:()=>api('/self-control',json('POST',{name:badName.trim(),start_date:date})),onSuccess:()=>{setBadName('');client.invalidateQueries({queryKey:['self-control']})}});
 const recordClean=useMutation({mutationFn:(id:number)=>api('/self-control/'+id+'/checkin',json('POST',{date,outcome:'clean',response:'Clean day recorded'})),onSuccess:()=>client.invalidateQueries({queryKey:['self-control']})});
 const resolve=useMutation({mutationFn:(id:number)=>api('/self-control/'+id+'/resolve',json('POST',{})),onSuccess:()=>client.invalidateQueries({queryKey:['self-control']})});
 const resist=async(id:number)=>{const next={...counts,[id]:Number(counts[id]||0)+1};await api('/settings',json('PATCH',{resisted_urge_counts:next}));await settings.refetch();};
 const trackers=control.data?.summary||[],logs=control.data?.logs||[];
 return <section className="atlas-v2-habit-mastery"><header><div><span className="atlas-v2-kicker">BEHAVIOUR / DUAL POLARITY</span><h2>Build what serves you. Protect what matters.</h2></div><div className="atlas-v2-habit-legend"><span><i/> Build</span><span><i/> Eliminate</span></div></header>
  <div className="atlas-v2-habit-columns">{variant !== 'eliminate' && (<section><div className="atlas-v2-habit-heading"><Activity size={16}/><div><b>Build</b><small>Good habits to establish</small></div></div><form onSubmit={e=>{e.preventDefault();if(goodName.trim())createGood.mutate()}}><input value={goodName} onChange={e=>setGoodName(e.target.value)} placeholder="Add a good habit"/><button disabled={!goodName.trim()}><Plus size={15}/></button></form>{(habits.data||[]).map(h=>{const done=!!(h.completed||h.done);return <article key={h.id}><button className={done?'is-done':''} onClick={()=>toggleGood.mutate(h.id)}><Check size={14}/></button><div><b>{h.title||h.name}</b><small>{h.streak||0} day momentum</small></div><div className="atlas-v2-habit-ring" style={{'--habit-progress':done?'100%':'0%'} as React.CSSProperties}><span>{done?'✓':h.streak||0}</span></div></article>})}</section>)}<section><div className="atlas-v2-habit-heading"><Shield size={16}/><div><b>Eliminate</b><small>Bad habits to leave behind</small></div></div><form onSubmit={e=>{e.preventDefault();if(badName.trim())createShield.mutate()}}><input value={badName} onChange={e=>setBadName(e.target.value)} placeholder="Add a behaviour to eliminate"/><button disabled={!badName.trim()}><Plus size={15}/></button></form>{trackers.map(t=>{const horizon=Number(t.streak||dayDiff(t.last_slip||t.start_date,date));return <article key={t.id}><div className="atlas-v2-shield-icon"><Shield size={16}/></div><div className="atlas-v2-shield-copy"><b>{t.name}</b><small>{horizon} clean horizon days</small></div><div className="atlas-v2-shield-actions"><button onClick={()=>void resist(t.id)}>Resisted urge +1 <strong>{counts[t.id]||0}</strong></button><button onClick={()=>recordClean.mutate(t.id)} title="Record a clean day">Clean day</button><button onClick={()=>resolve.mutate(t.id)} title="Mark this behaviour as eliminated">Eliminated</button></div></article>})}</section></div>
 </section>;
}
