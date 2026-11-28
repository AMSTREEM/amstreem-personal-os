import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command } from 'cmdk';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CornerDownLeft, Search, X } from 'lucide-react';
import { atlasCommandDestinations } from '../design/module-registry';

type Mode = 'go' | 'do' | 'ask';
type Preview = { mode: Mode; query: string; title: string; detail: string; destructive: boolean; destination?: string; proposal?: string };
const routes = atlasCommandDestinations.map((item, index) => ({ id:item.id, label:item.label, to:item.to, detail:'detail' in item ? item.detail : item.label, index:index+1 }));
const destructive = /\b(delete|remove|erase|destroy|archive|cancel|discard|clear|complete|finish|submit|send|publish|share|overwrite|reset|disable|revoke)\b/i;
const fuzzy = (query:string, text:string) => {
  const q=query.toLowerCase().replace(/[^a-z0-9]/g,'');
  const t=text.toLowerCase().replace(/[^a-z0-9]/g,'');
  if(!q)return 1;
  if(t.includes(q))return 100-q.length;
  let at=0,score=0;
  for(const char of q){const found=t.indexOf(char,at);if(found<0)return 0;score+=found===at?4:1;at=found+1;}
  return score;
};
function inferMode(raw:string):{mode:Mode;query:string}{
  const value=raw.trimStart();
  if(value.startsWith('>'))return {mode:'go',query:value.slice(1).trimStart()};
  if(value.startsWith('?'))return {mode:'ask',query:value.slice(1).trimStart()};
  if(value.startsWith('/'))return {mode:'do',query:value.slice(1).trimStart()};
  if(/^(ask|why|how|explain|think)\b/i.test(value))return {mode:'ask',query:value};
  if(/^(new|create|add|move|reschedule|delete|remove|archive|complete|finish|cancel|clear|reset|send|publish|share|overwrite)\b/i.test(value))return {mode:'do',query:value};
  return {mode:'go',query:value};
}
export function OmniCommand({onPreview}:{onPreview:(preview:Preview|null)=>void}){
  const navigate=useNavigate();
  const location=useLocation();
  const [open,setOpen]=useState(false),[raw,setRaw]=useState(''),[scope,setScope]=useState<string|null>('Portfolio');
  const input=useRef<HTMLInputElement>(null);
  const parsed=inferMode(raw);
  const isDestructive=parsed.mode==='do'&&destructive.test(parsed.query);
  const matches=useMemo(()=>routes.map(route=>({...route,score:fuzzy(parsed.query,route.label+' '+route.detail+' '+route.id)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,10),[parsed.query]);
  const preview=useMemo<Preview|null>(()=>{
    if(!raw.trim())return null;
    if(parsed.mode==='go'){
      const target=matches[0];
      return target?{mode:'go',query:parsed.query,title:target.label,detail:target.detail,destructive:false,destination:target.to}:{mode:'go',query:parsed.query,title:'Search workspace',detail:'Search available destinations and workspace records.',destructive:false};
    }
    if(parsed.mode==='ask')return {mode:'ask',query:parsed.query,title:'Ask Intelligence',detail:'Your question will be sent with the current module and scope as context.',destructive:false,destination:'/v2/intelligence'};
    return isDestructive?{mode:'do',query:parsed.query,title:'Airlock proposal required',detail:'This action can change or remove existing information. It will not run now.',destructive:true,proposal:parsed.query}:{mode:'do',query:parsed.query,title:'Action preview',detail:'Review the action before pressing Enter. No changes are made while you type.',destructive:false};
  },[raw,parsed.mode,parsed.query,matches,isDestructive]);
  useEffect(()=>{onPreview(preview);},[preview,onPreview]);
  useEffect(()=>{
    const handler=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setOpen(true);setRaw('');}
      if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);}
    };
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
  },[open]);
  useEffect(()=>{if(open)requestAnimationFrame(()=>input.current?.focus());},[open]);
  const close=()=>{setOpen(false);setRaw('');};
  const selectRoute=(to:string)=>{close();navigate(to);};
  const submit=()=>{
    if(!preview)return;
    if(preview.mode==='go'&&preview.destination){selectRoute(preview.destination);return;}
    if(preview.mode==='ask'){window.dispatchEvent(new CustomEvent('amstreem:omni-ask',{detail:{prompt:parsed.query,scope,currentModule:location.pathname}}));close();navigate('/v2/intelligence',{state:{omniPrompt:parsed.query,omniContext:{scope,currentModule:location.pathname}}});return;}
    if(preview.mode==='do'&&preview.destructive){
      const proposal={id:crypto.randomUUID(),verb:parsed.query,scope,createdAt:new Date().toISOString(),status:'pending'};
      window.dispatchEvent(new CustomEvent('amstreem:airlock-proposal',{detail:proposal}));
      close();return;
    }
    window.dispatchEvent(new CustomEvent('amstreem:omni-action',{detail:{command:parsed.query,scope}}));close();
  };
  return <>
    <button type="button" className="v2-omni v2-omni-trigger" onClick={()=>{setOpen(true);setRaw('');}} aria-label="Open command bar"><span className="v2-omni__spark">✳</span><span>Go somewhere, do something, or ask…</span><kbd>⌘ K</kbd></button>
    {open&&<div className="v2-omni-overlay" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)close();}}>
      <section className="v2-omni-dialog" role="dialog" aria-modal="true" aria-label="Omni command bar">
        <div className="v2-omni-dialog__top"><span className="v2-omni-dialog__mark">✳</span><Command label="Omni command bar" shouldFilter={false} loop onKeyDown={event=>{
          if(event.key==='Enter'){event.preventDefault();submit();}
          if(event.key==='Escape'){event.preventDefault();close();}
          if(!raw.trim()&&/^[1-9]$/.test(event.key)){const route=routes[Number(event.key)-1];if(route){event.preventDefault();selectRoute(route.to);}}
        }}>
          <Command.Input ref={input} value={raw} onValueChange={setRaw} placeholder="Go to a module, / do something, or ? ask…" />
        </Command><button type="button" className="v2-omni-close" onClick={close} aria-label="Close command bar"><X size={17}/></button></div>
        <div className="v2-omni-modes" aria-label="Command modes">
          {(['go','do','ask'] as const).map(mode=><button key={mode} type="button" className={parsed.mode===mode?'is-active':''} onClick={()=>setRaw(mode==='go'?'> ':mode==='do'?'/ ':'? ')}>{mode.toUpperCase()}</button>)}
          <span className="v2-omni-mode-hint">Prefix with &gt; / ? to switch modes</span>
        </div>
        <div className="v2-omni-scope"><span>Scope</span>{scope?<><b>{scope}</b><button type="button" onClick={()=>setScope(null)} aria-label="Clear scope"><X size={13}/></button></>:<><b>All workspace</b><button type="button" onClick={()=>setScope('Portfolio')} aria-label="Restore Portfolio scope">Restore</button></>}</div>
        <div className="v2-omni-results">
          <Command.List>
            <Command.Empty>No matching destinations. Try a module name or a verb.</Command.Empty>
            {parsed.mode==='go'&&<Command.Group heading="Destinations">{matches.map(route=><Command.Item key={route.id} value={route.id} onSelect={()=>selectRoute(route.to)}><span className="v2-omni-result-icon"><ArrowRight size={15}/></span><span>{route.label}<small>{route.detail}</small></span><kbd>{route.index}</kbd></Command.Item>)}</Command.Group>}
            {parsed.mode==='do'&&<Command.Group heading={isDestructive?'Proposal preview':'Action preview'}><Command.Item value={parsed.query||'type a command'} onSelect={submit}><span className="v2-omni-result-icon">{isDestructive?'!':'↳'}</span><span>{preview?.title}<small>{preview?.detail}</small></span><kbd>Enter</kbd></Command.Item></Command.Group>}
            {parsed.mode==='ask'&&<Command.Group heading="Intelligence"><Command.Item value="Ask Intelligence" onSelect={submit}><span className="v2-omni-result-icon">?</span><span>Ask Intelligence<small>Attach current module and scope</small></span><kbd>Enter</kbd></Command.Item></Command.Group>}
          </Command.List>
        </div>
        <div className="v2-omni-footer"><span><CornerDownLeft size={12}/> Enter to select</span><span>1–9 quick jump</span><span>Esc close</span></div>
      </section>
    </div>}
  </>;
}
