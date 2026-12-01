import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, Check, Clapperboard, Compass, Dumbbell, Plus, ReceiptText } from 'lucide-react';
import { api, json } from '../lib/api';
import '../styles/atlas-systems-studio.css';

type SystemId = 'content' | 'travel' | 'fitness' | 'subscriptions' | 'reading';
type SystemTemplate = { id:SystemId; title:string; eyebrow:string; description:string; tasks:string[]; icon:typeof Compass };
const templates:SystemTemplate[] = [
 {id:'content',title:'Content Hub',eyebrow:'CREATE / PUBLISH',description:'A practical pipeline for ideas, drafts, production and publishing.',tasks:['Define your content pillars','Choose the audience and format','Draft the first piece','Review and publish','Capture performance notes'],icon:Clapperboard},
 {id:'travel',title:'Travel Planner',eyebrow:'PLAN / EXPLORE',description:'Bring destination research, budget, bookings and itinerary into one trip project.',tasks:['Choose destination and dates','Set the trip budget','Research transport and accommodation','Build the day-by-day itinerary','Confirm bookings and essentials'],icon:Compass},
 {id:'fitness',title:'Training System',eyebrow:'TRAIN / RECOVER',description:'Organise a training block, sessions, recovery and weekly progression reviews.',tasks:['Define the training objective','Set the weekly training schedule','Record baseline measurements','Log the first training session','Complete the weekly review'],icon:Dumbbell},
 {id:'subscriptions',title:'Subscription Review',eyebrow:'AUDIT / OPTIMISE',description:'Review recurring services, renewal dates, actual usage and keep-or-cancel decisions.',tasks:['List every active subscription','Record price and renewal date','Check actual usage','Decide keep, pause or cancel','Review the list next month'],icon:ReceiptText},
 {id:'reading',title:'Book Tracker',eyebrow:'READ / REMEMBER',description:'Add a book to your existing Atlas reading library and keep it alongside your notes.',tasks:[],icon:BookOpen}
];
export function AtlasSystemsStudio(){
 const client=useQueryClient();
 const [selected,setSelected]=useState<SystemId>('content');
 const [name,setName]=useState('Content Hub');
 const [created,setCreated]=useState('');
 const active=templates.find(item=>item.id===selected)!;
 const create=useMutation({
  mutationFn:async()=>{
   const title=name.trim();
   if(!title) throw new Error('Give this workspace a name first.');
   if(selected==='reading') return api('/reading-items',json('POST',{title,item_type:'book'}));
   const project=await api<{id:number}>('/projects',json('POST',{title,description:active.description}));
   for(const task of active.tasks) await api('/tasks',json('POST',{title:task,category:active.title,due_date:null,project_id:project.id,priority:2}));
   return project;
  },
  onSuccess:async()=>{await Promise.all([client.invalidateQueries({queryKey:['projects']}),client.invalidateQueries({queryKey:['tasks']}),client.invalidateQueries({queryKey:['reading-items']})]);setCreated(name.trim());}
 });
 const choose=(item:SystemTemplate)=>{setSelected(item.id);setName(item.id==='reading'?'':item.title);setCreated('');create.reset();};
 return <section className="atlas-systems-studio">
  <header className="atlas-systems-heading"><div><span className="atlas-v3-eyebrow">ATLAS STUDIO / REFERENCE SYSTEMS</span><h2>Purpose-built spaces. One connected Atlas.</h2><p>Start from a proven workflow. Projects and tasks stay in your existing workspace; books go into your reading library.</p></div><span className="atlas-systems-count">05 SYSTEM STARTERS</span></header>
  <div className="atlas-systems-grid">{templates.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={'atlas-system-card'+(selected===item.id?' is-selected':'')} onClick={()=>choose(item)} aria-pressed={selected===item.id}><span className="atlas-system-icon"><Icon size={18}/></span><span className="atlas-system-eyebrow">{item.eyebrow}</span><b>{item.title}</b><small>{item.description}</small><span className="atlas-system-open">Select system <ArrowUpRight size={14}/></span></button>})}</div>
  <form className="atlas-system-create" onSubmit={event=>{event.preventDefault();create.mutate();}}>
   <div><span className="atlas-v3-eyebrow">CREATE FROM TEMPLATE</span><h3>{active.title}</h3><p>{selected==='reading'?'Add a book directly to your reading library.':active.tasks.length+' starter actions will be linked to one new project.'}</p></div>
   <label><span>{selected==='reading'?'Book title':'Workspace name'}</span><input value={name} onChange={event=>{setName(event.target.value);setCreated('');}} placeholder={selected==='reading'?'Enter a book title':'Name this workspace'} required/></label>
   <button type="submit" disabled={!name.trim()||create.isPending}><Plus size={15}/>{create.isPending?'Creating…':selected==='reading'?'Add to library':'Create workspace'}</button>
   {create.isError&&<p className="atlas-system-feedback is-error" role="alert">{create.error instanceof Error?create.error.message:'Could not create this system. Please try again.'}</p>}
   {created&&!create.isError&&<p className="atlas-system-feedback" role="status"><Check size={14}/> {created} created and saved to Atlas.</p>}
  </form>
 </section>;
}
