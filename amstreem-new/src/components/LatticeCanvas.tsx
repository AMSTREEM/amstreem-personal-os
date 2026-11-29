import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { CheckCircle2, Layers3, Target, ZoomIn, ZoomOut, Maximize2, Orbit, Plus } from 'lucide-react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  getBezierPath,
  Handle,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
} from '@xyflow/react';
import type { Connection, Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import { levelForZoom } from '../kernel/graph.store';
import { useLensTarget } from '../design/ContextLens';
import { buildLatticeGraph, type LatticeItem, type LatticeNodeData } from '../modules/lattice/graph';

type Item = LatticeItem;
type NodeData = LatticeNodeData;

function SemanticNode({ data }: NodeProps<Node<NodeData>>) {
  const { zoom } = useViewport();
  const level = levelForZoom(zoom);
  const item = data.item;

  return (
    <div data-lens-target={item.id} data-lens-parent={item.parent_id || ''} data-lens-kind={item.kind} className={'lattice-node lattice-' + item.kind + ' lattice-level-' + level + (item.status === 'completed' ? ' complete' : '') + (data.isOrphan ? ' lattice-orphan' : '')}>
      <Handle type="target" position={Position.Top} />
      <span className="lattice-kind-badge">{item.kind === 'goal' ? <Target size={12}/> : item.kind === 'project' ? <Layers3 size={12}/> : <CheckCircle2 size={12}/>}<span className="lattice-kind">{level === 0 ? 'AMBITION' : level === 1 ? 'GOAL' : level === 2 ? item.kind.toUpperCase() : 'TASK'}</span></span>
      <strong>{item.title}</strong>
      {level >= 2 && item.description && <small>{item.description}</small>}
      {level === 3 && <small>{item.status} · {item.due_date || 'No date'}</small>}
      {data.isOrphan && level >= 2 && <small className="lattice-orphan-label">UNLINKED · ON THE RIM</small>}
      <span className="lattice-connection-count" title={(Number(data.connectionCount)||0)+' connected items'}>{Number(data.connectionCount)||0} LINKS</span>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

function LineageEdge(props: EdgeProps<Edge>) {
  const [path] = getBezierPath(props);
  const relation = String(props.data?.relation || 'lineage');
  const stroke = relation === 'goal-project' ? 'var(--observed)' : relation === 'project-task' ? 'var(--recommended)' : 'var(--accent-500)';
  return <BaseEdge path={path} markerEnd={props.markerEnd} style={{ ...props.style, stroke, strokeWidth: 1.8, filter: 'drop-shadow(0 0 4px color-mix(in srgb, ' + stroke + ' 35%, transparent))' }} />;
}

const nodeTypes = { semantic: SemanticNode };
const edgeTypes = { lineage: LineageEdge };

function LatticeCanvasInner({
  items,
  onLink, onCreateNode,
}: {
  items: Item[];
  onLink: (childId: string, parentId: string) => Promise<void>;
  onCreateNode?: () => void;
}) {
  const initial = useMemo(() => buildLatticeGraph(items), [items]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges);
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const lens = useLensTarget();
  const [nodeFilter, setNodeFilter] = useState<'all' | 'goal' | 'project' | 'task'>('all');
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [orbitalLayout, setOrbitalLayout] = useState(false);
  const visibleNodes = useMemo(() => nodeFilter === 'all' ? nodes : nodes.filter(node => node.data.item.kind === nodeFilter), [nodes, nodeFilter]);
  const visibleIds = useMemo(() => new Set(visibleNodes.map(node => node.id)), [visibleNodes]);
  const visibleEdges = useMemo(() => edges.filter(edge => visibleIds.has(edge.source) && visibleIds.has(edge.target)).map(edge => ({ ...edge, animated: true, style: { ...edge.style, opacity: hoveredNode && edge.source !== hoveredNode && edge.target !== hoveredNode ? 0.14 : 1 } })), [edges, visibleIds, hoveredNode]);
  const neighborhood = useMemo(() => {
    if (!hoveredNode) return new Set<string>();
    const linked = new Set<string>([hoveredNode]);
    edges.forEach(edge => { if (edge.source === hoveredNode) linked.add(edge.target); if (edge.target === hoveredNode) linked.add(edge.source); });
    return linked;
  }, [edges, hoveredNode]);
  const spotlightNodes = useMemo(() => visibleNodes.map(node => ({ ...node, data: { ...node.data, connectionCount: edges.filter(edge => edge.source === node.id || edge.target === node.id).length }, className: hoveredNode ? (neighborhood.has(node.id) ? 'lattice-spotlight' : 'lattice-dimmed') : '' })), [visibleNodes, hoveredNode, neighborhood, edges]);

  useEffect(() => {
    setNodes(initial.nodes);
    setEdges(initial.edges);
  }, [initial, setNodes, setEdges]);

  const connect = useCallback(async (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const parent = items.find((item) => item.id === connection.source);
    const child = items.find((item) => item.id === connection.target);
    if (!parent || !child) return;
    const valid =
      (parent.kind === 'goal' && (child.kind === 'project' || child.kind === 'task')) ||
      (parent.kind === 'project' && child.kind === 'task');
    if (!valid) return;

    await onLink(child.id, parent.id);
    setEdges((current) =>
      addEdge(
        {
          ...connection,
          type: 'lineage',
          style: { stroke: 'var(--accent-500)', strokeWidth: 1.5 },
        },
        current,
      ),
    );
  }, [items, onLink, setEdges]);

  const flyToNode = useCallback((_event: MouseEvent, node: Node<NodeData>) => {
    void fitView({ nodes: [{ id: node.id }], duration: 200, padding: 0.65 });
  }, [fitView]);

  const flyToAll = useCallback(() => {
    void fitView({ duration: 420, padding: 0.2 });
  }, [fitView]);

  const toggleOrbital = useCallback(() => {
    setOrbitalLayout(current => {
      const next = !current;
      setNodes(currentNodes => currentNodes.map(node => {
        const group = node.data.item.kind;
        const peers = currentNodes.filter(candidate => candidate.data.item.kind === group);
        const peerIndex = peers.findIndex(candidate => candidate.id === node.id);
        const radius = group === 'goal' ? 105 : group === 'project' ? 255 : 405;
        const angle = (Math.PI * 2 * peerIndex / Math.max(1, peers.length)) - Math.PI / 2;
        return { ...node, position: next ? { x: 560 + Math.cos(angle) * radius, y: 360 + Math.sin(angle) * radius } : initial.nodes.find(original => original.id === node.id)?.position || node.position };
      }));
      return next;
    });
    window.setTimeout(() => void fitView({ duration: 420, padding: 0.18 }), 30);
  }, [fitView, setNodes, initial.nodes]);

  return (
    <section className="lattice-shell">
      <div className="lattice-topline">
        <div>
          <span className="kicker">PROJECTS · SEMANTIC MAP</span>
          <h3>Your life, connected.</h3>
          <p>Zoom from direction to the next action. Drag an unlinked item onto a goal or project to connect it; double-click any node to focus it.</p>
        </div>
        <div className="lattice-legend">
          <span>AMBITION / GOAL</span><span>PROJECT</span><span>TASK</span><span>UNLINKED · OUTER RIM</span>
        </div>
      </div>
      <div className="lattice-canvas">
        <ReactFlow
          nodes={spotlightNodes}
          edges={visibleEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={connect}
          onNodeClick={(_event, node) => lens.selectTarget(node.id)}
          onNodeDoubleClick={flyToNode}
          onNodeMouseEnter={(_event, node) => setHoveredNode(node.id)}
          onNodeMouseLeave={() => setHoveredNode(null)}
          fitView
          minZoom={0.15}
          maxZoom={4}
          onlyRenderVisibleElements
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--line-2)" />
          <Controls />
          <Panel position="top-left">
            <div className="lattice-toolbar" aria-label="Lattice canvas controls">
              <div className="lattice-filter-group">{(['all','goal','project','task'] as const).map(kind=><button type="button" key={kind} aria-pressed={nodeFilter===kind} className={nodeFilter===kind?'active':''} onClick={()=>setNodeFilter(kind)}>{kind==='all'?'All':kind==='goal'?'Goals':kind==='project'?'Projects':'Tasks'}</button>)}</div>
              <span className="lattice-toolbar-divider"/>
              <button type="button" onClick={()=>void zoomOut({duration:160})} aria-label="Zoom out"><ZoomOut size={14}/></button>
              <button type="button" onClick={()=>void zoomIn({duration:160})} aria-label="Zoom in"><ZoomIn size={14}/></button>
              <button type="button" onClick={toggleOrbital} aria-pressed={orbitalLayout}><Orbit size={14}/><span>{orbitalLayout?'Lattice':'Orbital Layout'}</span></button>
              <button type="button" onClick={flyToAll} aria-label="Fit constellation"><Maximize2 size={14}/><span>Fit</span></button>
              {onCreateNode && <button type="button" onClick={onCreateNode}><Plus size={14}/><span>New Node</span></button>}
            </div>
          </Panel>
          <MiniMap pannable zoomable nodeColor={() => 'var(--accent-700)'} />
          <Panel position="top-right">
            <div className="life-ring-label">
              <span>LIFE RING</span>
              <i>Rest</i><i>Relationships</i><i>Recreation</i><i>Health</i>
              <button type="button" onClick={flyToAll}>View all</button>
            </div>
          </Panel>
        </ReactFlow>
        {!items.length && <div className="lattice-empty">Add a goal to begin your map.</div>}
      </div>
      <div className="lattice-footnote">Hover a node to illuminate its immediate connections. Four semantic zoom levels: Ambitions → Goals → Projects → Tasks. Orphans stay visible on the outer rim until you connect them.</div>
    </section>
  );
}

export default function LatticeCanvas(props: {
  items: Item[];
  onLink: (childId: string, parentId: string) => Promise<void>;
  onCreateNode?: () => void;
}) {
  return (
    <ReactFlowProvider>
      <LatticeCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
