import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background, BackgroundVariant, Controls, Handle, MiniMap, Position, ReactFlow,
  ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CircleDot, Crosshair, Link2, Maximize2, Sparkles } from 'lucide-react';
import { useGraphStore, type GraphEntity, type GraphEdge } from '../../kernel/graph.store';
import { supabase } from '../../lib/supabase';
import { api } from '../../lib/api';
import { attentionMass, LATTICE_CROSSFADE_MS, LATTICE_RENDER_MARGIN, LATTICE_ZOOM, levelForZoom, type SemanticZoomLevel } from './zoom';
import './lattice.css';

type LatticeNodeData = {
  entity: GraphEntity;
  level: SemanticZoomLevel;
  progress: number;
  nextAction: string;
  blocker: string | null;
  lastTouched: string;
  today: boolean;
  orphan: boolean;
  attention: number;
  intrinsic?: string;
  onFocus: (entity: GraphEntity) => void;
} & Record<string, unknown>;
type LatticeNode = Node<LatticeNodeData, 'lattice'>;
type LatticeEdge = Edge<{ relation: string }, 'lattice'>;

function entityKind(entity: GraphEntity): 'ambition'|'goal'|'project'|'task' {
  if (['ambition','goal','project','task'].includes(entity.kind)) return entity.kind as 'ambition'|'goal'|'project'|'task';
  if (entity.kind === 'event' || entity.kind === 'habit' || entity.kind === 'memory' || entity.kind === 'note') return 'task';
  return 'project';
}
function readNumber(body: Record<string, unknown>, key: string) { const n=Number(body[key]); return Number.isFinite(n)?n:0; }
function readString(body: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) { const value=body[key]; if(typeof value==='string' && value.trim()) return value; }
  return '';
}
function parentSource(entity: GraphEntity) {
  const body=entity.body || {};
  if(entity.kind==='project') return readString(body,'goal_id');
  if(entity.kind==='task') return readString(body,'project_id') || readString(body,'goal_id');
  return '';
}
function positionNodes(entities: GraphEntity[], edges: GraphEdge[]): LatticeNode[] {
  const linked = new Set<string>();
  const parent = new Map<string,string>();
  for(const edge of edges) { linked.add(edge.dst); linked.add(edge.src); parent.set(edge.dst,edge.src); }
  const bySource = new Map(entities.map(entity=>[entity.source_id || entity.id,entity.id]));
  for(const entity of entities) {
    const sourceParent=parentSource(entity);
    const resolved=bySource.get(sourceParent);
    if(resolved) { linked.add(entity.id); linked.add(resolved); parent.set(entity.id,resolved); }
  }
  const roots=entities.filter(entity=>entityKind(entity)==='ambition'||entityKind(entity)==='goal');
  const regular=entities.filter(entity=>linked.has(entity.id));
  const orphans=entities.filter(entity=>!linked.has(entity.id));
  const nodes:LatticeNode[]=[];
  const add=(entity:GraphEntity,index:number,total:number,orphan:boolean)=>{
    const kind=entityKind(entity);
    const body=entity.body||{};
    const angle=(index/Math.max(1,total))*Math.PI*2;
    const radius=kind==='goal'?310:kind==='project'?560:kind==='task'?790:80;
    const p=parent.get(entity.id);
    const parentIndex=p?Math.max(0,roots.findIndex(root=>root.id===p)):index%Math.max(1,roots.length);
    const rootAngle=(parentIndex/Math.max(1,roots.length))*Math.PI*2;
    const offset=kind==='ambition'?0:kind==='goal'?0:kind==='project'?0:0;
    const x=orphan?Math.cos(angle)*1160:Math.cos(rootAngle+offset)*radius+(kind==='ambition'?0:Math.cos(angle)*55);
    const y=orphan?Math.sin(angle)*740:Math.sin(rootAngle+offset)*radius+(kind==='ambition'?0:Math.sin(angle)*55);
    const done=Boolean(body.done)||Boolean(body.completed)||['completed','done'].includes(String(body.status||'').toLowerCase());
    const totalTasks=Math.max(1,readNumber(body,'total')||1);
    const progress=Math.min(100,Math.max(0,readNumber(body,'progress')|| (done?100:0)));
    const activity=Array.isArray(body.attention_last_30_days)?body.attention_last_30_days.map(value=>Number(value)||0):[];
    const mass=attentionMass(activity);
    nodes.push({id:entity.id,type:'lattice',position:{x,y},data:{
      entity,level:2,progress:progress||Math.min(100,readNumber(body,'completed')/totalTasks*100),
      nextAction:readString(body,'next_action','nextAction','description') || 'Choose the next action',
      blocker:readString(body,'blocker','blocked_by') || null,
      lastTouched:readString(body,'updated_at','created_at') || entity.created_at,
      today:Boolean(body.today)||Boolean(body.is_today),orphan,attention:readNumber(body,'attention')||1,
      intrinsic:readString(body,'life_area','intrinsic_area'),onFocus:()=>{}
    },style:{width:kind==='ambition'?mass:kind==='goal'?170:kind==='project'?210:190}});
  };
  regular.forEach((entity,index)=>add(entity,index,regular.length,false));
  orphans.forEach((entity,index)=>add(entity,index,orphans.length,true));
  return nodes;
}

const SemanticNode=memo(function SemanticNode({data,selected}:NodeProps<LatticeNode>) {
  const kind=entityKind(data.entity);
  const [label,setLabel]=useState(data.entity.title);
  const [morph,setMorph]=useState(false);
  useEffect(()=>setLabel(data.entity.title),[data.entity.title]);
  useEffect(()=>{setMorph(true);const timer=window.setTimeout(()=>setMorph(false),LATTICE_CROSSFADE_MS);return()=>window.clearTimeout(timer);},[data.level]);
  return <div className={['lattice-node',`lattice-node--${kind}`,`lattice-node--zoom-${data.level}`,morph?'is-morphing':'',data.orphan?'is-orphan':'',data.today?'is-today':'',selected?'is-selected':''].join(' ')} onDoubleClick={()=>data.onFocus(data.entity)}>
    <Handle type="target" position={Position.Top} />
    {data.level===0 ? <><span className="lattice-node__mass"/><strong>{data.entity.title}</strong></> :
    data.level===1 ? <><div className="lattice-node__capsule"><span className="lattice-node__progress" style={{'--progress':`${data.progress}%`} as React.CSSProperties}/><strong>{data.entity.title}</strong><small>{Math.round(data.progress)}%</small></div></> :
    data.level===2 ? <><div className="lattice-node__eyebrow">{kind.toUpperCase()}</div><strong>{data.entity.title}</strong><p>{data.nextAction}</p>{data.blocker&&<span className="lattice-node__blocker">Blocked · {data.blocker}</span>}<small className="lattice-node__mono">TOUCHED {data.lastTouched.slice(0,10)}</small></> :
    <><label className="lattice-node__task"><input type="checkbox" checked={Boolean(data.entity.body.done||data.entity.body.completed)} readOnly aria-label={`Complete ${data.entity.title}`}/><input aria-label="Task title" value={label} onChange={event=>setLabel(event.target.value)} onBlur={()=>{if(label.trim()!==data.entity.title) window.dispatchEvent(new CustomEvent('amstreem:lattice-edit',{detail:{id:data.entity.id,title:label.trim()}}));}}/><span/></label></>}
    {data.orphan&&<span className="lattice-node__attach"><Link2 size={12}/> Attach?</span>}
    <Handle type="source" position={Position.Bottom}/>
  </div>;
});

const SemanticEdge=memo(function SemanticEdge({id,sourceX,sourceY,targetX,targetY,style}:EdgeProps<LatticeEdge>) {
  const mid=(sourceY+targetY)/2;
  return <path id={id} d={`M ${sourceX},${sourceY} C ${sourceX},${mid} ${targetX},${mid} ${targetX},${targetY}`} className="lattice-edge" style={style}/>;
});
const nodeTypes={lattice:SemanticNode};
const edgeTypes={lattice:SemanticEdge};

function LifeRing({enabled,onDrop}:{enabled:boolean;onDrop:(area:string)=>void}) {
  const areas=['Rest','Relationships','Recreation',...(enabled?['Faith']:[]),'Health'];
  return <div className="lattice-life-ring" aria-label="Life Ring intrinsic areas">
    <div className="lattice-life-ring__title"><CircleDot size={13}/> LIFE RING</div>
    <div className="lattice-life-ring__segments">{areas.map(area=><div key={area} className="lattice-life-ring__segment" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const id=event.dataTransfer.getData('application/x-lattice-node');if(id)onDrop(area);}}><span>{area}</span></div>)}</div>
    <small>Drag a task here · life beyond goals counts</small>
  </div>;
}

function CanvasInner({entities,edges,onFocus,onLink,onIntrinsic,faithEnabled}:{entities:GraphEntity[];edges:GraphEdge[];onFocus:(entity:GraphEntity)=>void;onLink:(source:string,target:string)=>void;onIntrinsic:(entityId:string,area:string)=>void;faithEnabled:boolean}) {
  const {fitView,getZoom,setCenter,getNode}=useReactFlow();
  const [nodes,setNodes,onNodesChange]=useNodesState<LatticeNode>([]);
  const [flowEdges,setFlowEdges,onEdgesChange]=useEdgesState<LatticeEdge>([]);
  const [zoom,setZoom]=useState(1);
  const [activeEntity,setActiveEntity]=useState<GraphEntity|null>(null);
  const latticeEntities=useMemo(()=>entities.filter(entity=>['ambition','goal','project','task'].includes(entity.kind)),[entities]);
  const nodeLookup=useMemo(()=>new Map(latticeEntities.map(entity=>[entity.id,entity])),[latticeEntities]);
  useEffect(()=>{
    const next=positionNodes(latticeEntities,edges);
    next.forEach(node=>{node.data.onFocus=entity=>{setActiveEntity(entity);onFocus(entity);};});
    setNodes(next);
    const nextEdges:LatticeEdge[]=edges.map(edge=>({id:edge.id,source:edge.src,target:edge.dst,type:'lattice',data:{relation:edge.type}}));
    const linked=new Set(nextEdges.map(edge=>edge.source+':'+edge.target));
    for(const entity of latticeEntities) {
      const parent=parentSource(entity);
      const resolved=entities.find(item=>item.source_id===parent);
      if(resolved&&!linked.has(resolved.id+':'+entity.id)) nextEdges.push({id:`legacy-${resolved.id}-${entity.id}`,source:resolved.id,target:entity.id,type:'lattice',data:{relation:'serves'}});
    }
    setFlowEdges(nextEdges);
  },[latticeEntities,edges,setNodes,setFlowEdges,onFocus]);
  useEffect(()=>{const handler=()=>setZoom(getZoom());window.addEventListener('resize',handler);return()=>window.removeEventListener('resize',handler);},[getZoom]);
  const currentLevel=levelForZoom(zoom);
  useEffect(()=>{setNodes(current=>current.map(node=>node.data.level===currentLevel?node:{...node,data:{...node.data,level:currentLevel}}));},[currentLevel,setNodes]);
  const connect=useCallback((connection:Connection)=>{if(connection.source&&connection.target)onLink(connection.source,connection.target);},[onLink]);
  const draggedNode=useRef<string|null>(null);
  const onNodeDragStart=useCallback((_event:MouseEvent|TouchEvent,node:LatticeNode)=>{draggedNode.current=node.id;},[]);
  const onNodeDragStop=useCallback((event:MouseEvent|TouchEvent,node:LatticeNode)=>{
    const touch='changedTouches' in event ? event.changedTouches[0] : null;
    const clientX=touch?.clientX ?? ('clientX' in event ? event.clientX : 0);
    const clientY=touch?.clientY ?? ('clientY' in event ? event.clientY : 0);
    const hit=document.elementFromPoint(clientX,clientY);
    const lifeSegment=hit?.closest('.lattice-life-ring__segment');
    if(lifeSegment&&entityKind(node.data.entity)==='task') {
      const area=(lifeSegment.textContent||'').trim();if(area)onIntrinsic(node.id,area);
      draggedNode.current=null;return;
    }
    const targetNode=hit?.closest<HTMLElement>('.react-flow__node[data-id]')?.dataset.id;
    if(targetNode&&targetNode!==node.id&&node.data.orphan) onLink(targetNode,node.id);
    draggedNode.current=null;
  },[onIntrinsic,onLink]);
  const flyTo=useCallback((nodeId:string)=>{
    const node=getNode(nodeId);if(!node)return;
    const width=Number(node.width)||190,height=Number(node.height)||100;
    void setCenter(node.position.x+width/2,node.position.y+height/2,{zoom:Math.min(2.1,LATTICE_ZOOM.max),duration:700});
    const entity=nodeLookup.get(nodeId);if(entity){setActiveEntity(entity);onFocus(entity);}
  },[getNode,nodeLookup,onFocus,setCenter]);
  const markIntrinsic=useCallback((area:string)=>{if(activeEntity)onIntrinsic(activeEntity.id,area);},[activeEntity,onIntrinsic]);
  return <div className="lattice-canvas">
    <div className="lattice-canvas__toolbar"><div><span className="lattice-canvas__eyebrow">DIRECTION / EXECUTION</span><h2>Your Lattice</h2><p>One connected view from ambition to the next action.</p></div><div className="lattice-canvas__tools"><span className="lattice-zoom-chip">ZOOM {zoom.toFixed(2)} · {['AMBITIONS','GOALS','PROJECTS','TASKS'][currentLevel]}</span><button type="button" onClick={()=>void fitView({duration:500,padding:LATTICE_RENDER_MARGIN})}><Maximize2 size={15}/> Fit</button><button type="button" onClick={()=>void fitView({duration:700,padding:.25})}><Crosshair size={15}/> Centre</button></div></div>
    <div className="lattice-canvas__viewport">
      <ReactFlow nodes={nodes} edges={flowEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={connect} onNodeDoubleClick={(_event,node)=>flyTo(node.id)} onNodeDragStart={onNodeDragStart} onNodeDragStop={onNodeDragStop} onMove={(_event,viewport)=>setZoom(viewport.zoom)} minZoom={LATTICE_ZOOM.min} maxZoom={LATTICE_ZOOM.max} onlyRenderVisibleElements nodesDraggable nodesConnectable elementsSelectable fitView proOptions={{hideAttribution:true}} defaultEdgeOptions={{type:'lattice'}}>
        <Background variant={BackgroundVariant.Dots} gap={28} size={1}/>
        <MiniMap position="bottom-left" pannable zoomable nodeColor={node=>Number((node.data as LatticeNodeData|undefined)?.attention||0)>3?'var(--am-danger)':Number((node.data as LatticeNodeData|undefined)?.attention||0)>1?'var(--am-warn)':'var(--am-accent-500)'} className="lattice-minimap"/>
        <Controls position="bottom-right" showInteractive={false}/>
      </ReactFlow>
      <LifeRing enabled={faithEnabled} onDrop={markIntrinsic}/>
      {activeEntity&&<div className="lattice-focus-card"><button type="button" aria-label="Close focused entity" onClick={()=>setActiveEntity(null)}>×</button><span>{activeEntity.kind.toUpperCase()}</span><strong>{activeEntity.title}</strong><small>Double-click any node to fly to it</small></div>}
    </div>
    <div className="lattice-canvas__footer"><span><Sparkles size={13}/> Semantic zoom · 200 ms crossfade</span><span>{nodes.length.toLocaleString()} nodes · {flowEdges.length.toLocaleString()} connections</span></div>
  </div>;
}

export function LatticeCanvas({faithEnabled:faithEnabledOverride}:{faithEnabled?:boolean}={}) {
  const [faithEnabled,setFaithEnabled]=useState(faithEnabledOverride??false);
  useEffect(()=>{
    if(faithEnabledOverride!==undefined){setFaithEnabled(faithEnabledOverride);return;}
    let active=true;
    void api<Record<string,string>>('/settings').then(settings=>{
      let areas:string[]=[];
      try{const parsed=JSON.parse(settings.life_areas||'[]');if(Array.isArray(parsed))areas=parsed.filter((item):item is string=>typeof item==='string');}catch{}
      if(active)setFaithEnabled(areas.includes('faith'));
    }).catch(()=>{if(active)setFaithEnabled(false);});
    return()=>{active=false;};
  },[faithEnabledOverride]);
  const entities=useGraphStore(state=>state.entities);
  const edges=useGraphStore(state=>state.edges);
  const selectedEntityId=useGraphStore(state=>state.selectedEntityId);
  const loadGraph=useGraphStore(state=>state.loadGraph);
  const setSelectedEntity=useGraphStore(state=>state.setSelectedEntity);
  const [linkError,setLinkError]=useState<string|null>(null);
  useEffect(()=>{void loadGraph(supabase);},[loadGraph]);
  const focus=useCallback((entity:GraphEntity)=>{setSelectedEntity(entity.id);window.dispatchEvent(new CustomEvent('amstreem:lattice-focus',{detail:{entity}}));},[setSelectedEntity]);
  const link=useCallback(async(source:string,target:string)=>{
    const byId=new Map(entities.map(entity=>[entity.id,entity]));
    const sourceEntity=byId.get(source),targetEntity=byId.get(target);
    if(!sourceEntity||!targetEntity){setLinkError('One of these items is no longer available. Refresh the Lattice and try again.');return;}
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setLinkError('Sign in again to connect these items.');return;}
    const materialized=[sourceEntity,targetEntity].map(entity=>({id:entity.id,user_id:user.id,kind:entity.kind,title:entity.title,body:entity.body,source_table:entity.source_table,source_id:entity.source_id}));
    const {error:materializeError}=await (supabase as any).from('entities').upsert(materialized,{onConflict:'user_id,source_table,source_id',ignoreDuplicates:true});
    if(materializeError){setLinkError(materializeError.message);return;}
    const {error}=await (supabase as any).from('edges').insert({user_id:user.id,src:source,dst:target,type:'serves',weight:1});
    if(error){setLinkError(error.message);return;}
    await loadGraph(supabase);setLinkError(null);
  },[entities,loadGraph]);
  const intrinsic=useCallback(async(entityId:string,area:string)=>{
    const {data:{user}}=await supabase.auth.getUser();if(!user)return;
    const entity=useGraphStore.getState().entities.find(item=>item.id===entityId);
    if(!entity){setLinkError('This item is no longer available. Refresh the Lattice and try again.');return;}
    const {error:materializeError}=await (supabase as any).from('entities').upsert({id:entity.id,user_id:user.id,kind:entity.kind,title:entity.title,body:entity.body,source_table:entity.source_table,source_id:entity.source_id},{onConflict:'user_id,source_table,source_id',ignoreDuplicates:true});
    if(materializeError){setLinkError(materializeError.message);return;}
    const {error}=await (supabase as any).from('entities').update({body:{...entity.body,intrinsic:true,life_area:area}}).eq('id',entityId).eq('user_id',user.id);
    if(error){setLinkError(error.message);return;}
    await loadGraph(supabase);
  },[loadGraph]);
  const active=entities.find(entity=>entity.id===selectedEntityId)||null;
  return <section className="lattice-module atlas-primitives">
    {linkError&&<div className="lattice-error" role="alert">{linkError}<button type="button" onClick={()=>setLinkError(null)}>Dismiss</button></div>}
    {active&&<div className="lattice-selected-summary"><span>IN FOCUS</span><strong>{active.title}</strong><button type="button" onClick={()=>setSelectedEntity(null)}>Clear focus</button></div>}
    <ReactFlowProvider><CanvasInner entities={entities} edges={edges} onFocus={focus} onLink={link} onIntrinsic={intrinsic} faithEnabled={faithEnabled}/></ReactFlowProvider>
  </section>;
}

const PerfNode = memo(function PerfNode({ data }: NodeProps<Node<{label:string},'perf'>>) {
  return <div className="lattice-perf-node"><span>{data.label}</span></div>;
});
const perfNodeTypes = { perf: PerfNode };

function PerfCanvas() {
  const { setViewport } = useReactFlow();
  const [fps,setFps] = useState<number|null>(null);
  const nodes = useMemo<Node<{label:string},'perf'>[]>(() => Array.from({length:1500},(_,index)=>({
    id:String(index),type:'perf',position:{x:(index%30)*260,y:Math.floor(index/30)*180},
    data:{label:`Node ${index+1}`},style:{width:180}
  })),[]);
  const edges = useMemo<Edge[]>(()=>Array.from({length:1499},(_,index)=>({
    id:`perf-${index}`,source:String(index),target:String(index+1),type:'lattice'
  })),[]);
  useEffect(()=>{
    let frame=0,last=0;
    const durations:number[]=[];
    let active=true;
    const tick=(now:number)=>{
      if(!active)return;
      if(last)durations.push(now-last);
      last=now;
      const phase=frame/120;
      void setViewport({x:-phase*220,y:-phase*140,zoom:1+Math.sin(phase*Math.PI*2)*0.22},{duration:0});
      frame++;
      if(frame<121){requestAnimationFrame(tick);return;}
      const average=durations.reduce((sum,value)=>sum+value,0)/Math.max(1,durations.length);
      setFps(1000/average);
    };
    const id=requestAnimationFrame(tick);
    return()=>{active=false;cancelAnimationFrame(id);};
  },[setViewport]);
  return <main className="lattice-perf-harness">
    <header><strong>1,500-node Lattice performance test</strong><span>Pan and zoom workload · visible-node rendering</span></header>
    <div className="lattice-perf-harness__canvas">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={perfNodeTypes} edgeTypes={edgeTypes}
        onlyRenderVisibleElements fitView={false} minZoom={LATTICE_ZOOM.min} maxZoom={LATTICE_ZOOM.max}
        defaultViewport={{x:0,y:0,zoom:0.7}} nodesDraggable={false} nodesConnectable={false}
        elementsSelectable={false} proOptions={{hideAttribution:true}}>
        <Background variant={BackgroundVariant.Dots} gap={28} size={1}/>
        <MiniMap position="bottom-left"/>
      </ReactFlow>
    </div>
    <output data-testid="lattice-perf-result" data-complete={fps===null?'false':'true'} data-fps={fps===null?'':fps.toFixed(2)}>
      {fps===null?'Measuring…':`Measured ${fps.toFixed(1)} FPS`}
    </output>
  </main>;
}

export function LatticePerformanceHarness() {
  return <ReactFlowProvider><PerfCanvas/></ReactFlowProvider>;
}
