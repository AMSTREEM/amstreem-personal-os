import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGraphStore, type GraphEdge } from './graph.store';
import { supabase } from '../lib/supabase';
type Connection={id:string;relation:string;direction:'up'|'side';from:string;to:string};
type LensContextValue={register:(id:string,element:HTMLElement|null)=>void;activeId:string|null};
const LensContext=createContext<LensContextValue|null>(null);
export function deriveLensConnections(edges:GraphEdge[],rootId:string):Connection[]{
 const incoming=new Map<string,GraphEdge[]>(),outgoing=new Map<string,GraphEdge[]>();
 for(const edge of edges){const a=outgoing.get(edge.src)||[];a.push(edge);outgoing.set(edge.src,a);const b=incoming.get(edge.dst)||[];b.push(edge);incoming.set(edge.dst,b);}
 const found:Connection[]=[],seen=new Set<string>();
 const add=(edge:GraphEdge,direction:'up'|'side')=>{const key=edge.id||[edge.src,edge.dst,edge.type].join(':');if(seen.has(key))return;seen.add(key);found.push({id:edge.id,relation:edge.type,direction,from:edge.src,to:edge.dst});};
 let frontier=[rootId],visited=new Set([rootId]);
 for(let depth=0;depth<4&&frontier.length;depth++){const next:string[]=[];for(const id of frontier){for(const edge of incoming.get(id)||[]){add(edge,'up');if(!visited.has(edge.src)){visited.add(edge.src);next.push(edge.src);}}}frontier=next;}
 for(const edge of [...(incoming.get(rootId)||[]),...(outgoing.get(rootId)||[])])add(edge,'side');
 return found;
}
export function LensProvider({children}:{children:ReactNode}){
 const edges=useGraphStore(s=>s.edges),entities=useGraphStore(s=>s.entities);
 useEffect(()=>{void useGraphStore.getState().loadGraph(supabase);},[]);
 const [targets,setTargets]=useState<Map<string,HTMLElement>>(new Map());const [activeId,setActiveId]=useState<string|null>(null);const [paths,setPaths]=useState<Array<{key:string;d:string;direction:'up'|'side';relation:string}>>([]);
 const timerRef=useRef<number|undefined>(undefined),rafRef=useRef<number|undefined>(undefined),targetsRef=useRef(targets);targetsRef.current=targets;
 const register=useCallback((id:string,element:HTMLElement|null)=>setTargets(current=>{const next=new Map(current);if(element)next.set(id,element);else next.delete(id);return next;}),[]);
 const clearTimer=useCallback(()=>{if(timerRef.current!==undefined){window.clearTimeout(timerRef.current);timerRef.current=undefined;}},[]);
 const clear=useCallback(()=>{clearTimer();setActiveId(null);setPaths([]);document.querySelectorAll('.lens-connected').forEach(el=>el.classList.remove('lens-connected','lens-root'));},[clearTimer]);
 const activate=useCallback((id:string)=>{if(targetsRef.current.has(id))setActiveId(id);},[]);
 const startAlt=useCallback(()=>{if(!hoveredTarget.current)return;clearTimer();timerRef.current=window.setTimeout(()=>{if(hoveredTarget.current)activate(hoveredTarget.current);},250);},[activate,clearTimer]);
 useEffect(()=>{const down=(event:KeyboardEvent)=>{if(event.key==='Alt'&&!event.repeat)startAlt();};const up=(event:KeyboardEvent)=>{if(event.key==='Alt')clear();};const blur=()=>clear();const touch=(event:Event)=>{const id=(event as CustomEvent<{id:string}>).detail?.id;if(id)activate(id);};const touchEnd=()=>clear();window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);window.addEventListener('amstreem:lens-activate',touch);window.addEventListener('amstreem:lens-deactivate',touchEnd);return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);window.removeEventListener('amstreem:lens-activate',touch);window.removeEventListener('amstreem:lens-deactivate',touchEnd);clearTimer();};},[startAlt,clear,activate,clearTimer]);
 useEffect(()=>{if(!activeId){setPaths([]);return;}const connected=deriveLensConnections(edges,activeId),allIds=new Set([activeId,...connected.flatMap(edge=>[edge.from,edge.to])]);
 const measure=()=>{const rects=new Map<string,DOMRect>();for(const id of allIds){const el=targetsRef.current.get(id);if(el){rects.set(id,el.getBoundingClientRect());el.classList.add('lens-connected');if(id===activeId)el.classList.add('lens-root');}}
 if(!rects.has(activeId)){clear();return;}const next=connected.flatMap((edge,index)=>{const a=rects.get(edge.from),b=rects.get(edge.to);if(!a||!b)return[];const x1=a.left+a.width/2,y1=a.top+a.height/2,x2=b.left+b.width/2,y2=b.top+b.height/2;const bend=edge.direction==='up'?Math.min(y1,y2)-Math.max(34,Math.abs(y1-y2)*.34):(x1+x2)/2;const d=edge.direction==='up'?'M '+x1+' '+y1+' C '+x1+' '+bend+', '+x2+' '+bend+', '+x2+' '+y2:'M '+x1+' '+y1+' C '+bend+' '+y1+', '+bend+' '+y2+', '+x2+' '+y2;return[{key:edge.id||String(index),d,direction:edge.direction,relation:edge.relation}];});setPaths(next);};
 rafRef.current=requestAnimationFrame(measure);const reposition=()=>{if(rafRef.current!==undefined)cancelAnimationFrame(rafRef.current);rafRef.current=requestAnimationFrame(measure);};window.addEventListener('resize',reposition,{passive:true});window.addEventListener('scroll',reposition,{passive:true,capture:true});return()=>{if(rafRef.current!==undefined)cancelAnimationFrame(rafRef.current);window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);document.querySelectorAll('.lens-connected').forEach(el=>el.classList.remove('lens-connected','lens-root'));};
 },[activeId,edges,targets,clear]);
 const context=useMemo(()=>({register,activeId}),[register,activeId]);
 return <LensContext.Provider value={context}>{children}{activeId&&typeof document!=='undefined'&&createPortal(<div className="context-lens" aria-hidden="true"><div className="context-lens__dim"/><svg className="context-lens__threads"><defs><filter id="lens-thread-glow"><feGaussianBlur stdDeviation="2.2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>{paths.map(path=><path key={path.key} d={path.d} className={'context-lens__thread context-lens__thread--'+path.direction+' context-lens__thread--'+path.relation} pathLength="1" filter="url(#lens-thread-glow)"/>)}</svg><span className="context-lens__label">{entities.find(item=>item.id===activeId)?.title||'Context lineage'}</span></div>,document.body)}</LensContext.Provider>;
}
export function extractLensText(node:React.ReactNode):string{if(node===null||node===undefined||typeof node==='boolean')return '';if(typeof node==='string'||typeof node==='number')return String(node);if(Array.isArray(node))return node.map(extractLensText).join(' ');if(React.isValidElement(node))return extractLensText((node.props as {children?:React.ReactNode}).children);return '';}

export function useLensAutoTarget(id:string|number|null|undefined,matchText:string){
 const entities=useGraphStore(state=>state.entities);
 const matched=useMemo(()=>id!==null&&id!==undefined?undefined:entities.filter(entity=>entity.title.trim().length>=3&&matchText.toLocaleLowerCase().includes(entity.title.toLocaleLowerCase().trim())).sort((a,b)=>b.title.length-a.title.length)[0]?.id,[entities,id,matchText]);
 return useLensTarget(id??matched);
}

export function useLensTarget(id:string|number|null|undefined){
 const context=useContext(LensContext),register=context?.register,key=id===null||id===undefined?'':String(id),ref=useRef<HTMLElement|null>(null),touchTimer=useRef<number|undefined>(undefined);
 useEffect(()=>{if(!register||!key)return;register(key,ref.current);return()=>register(key,null);},[register,key]);
 const setRef=useCallback((element:HTMLElement|null)=>{ref.current=element;if(register&&key)register(key,element);},[register,key]);
 const onPointerEnter=()=>{if(context&&key)hoveredTarget.current=key;};const onPointerLeave=()=>{if(hoveredTarget.current===key)hoveredTarget.current=null;};
 const onPointerDown=(event:React.PointerEvent<HTMLElement>)=>{if(event.pointerType!=='touch'||!context||!key)return;touchTimer.current=window.setTimeout(()=>window.dispatchEvent(new CustomEvent('amstreem:lens-activate',{detail:{id:key}})),400);};
 const stopTouch=()=>{if(touchTimer.current!==undefined){window.clearTimeout(touchTimer.current);touchTimer.current=undefined;}window.dispatchEvent(new CustomEvent('amstreem:lens-deactivate'));};
 return {ref:setRef,'data-lens-target':key||undefined,onPointerEnter,onPointerLeave,onPointerDown,onPointerUp:stopTouch,onPointerCancel:stopTouch};
}
const hoveredTarget={current:null as string|null};