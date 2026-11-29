import { useCallback, useEffect, useMemo } from 'react';
import type { MouseEvent } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  getSmoothStepPath,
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
import { buildLatticeGraph, type LatticeItem, type LatticeNodeData } from '../modules/lattice/graph';

type Item = LatticeItem;
type NodeData = LatticeNodeData;

function SemanticNode({ data }: NodeProps<Node<NodeData>>) {
  const { zoom } = useViewport();
  const level = levelForZoom(zoom);
  const item = data.item;

  return (
    <div className={'lattice-node lattice-' + item.kind + ' lattice-level-' + level + (item.status === 'completed' ? ' complete' : '') + (data.isOrphan ? ' lattice-orphan' : '')}>
      <Handle type="target" position={Position.Top} />
      <span className="lattice-kind">{level === 0 ? 'AMBITION' : level === 1 ? 'GOAL' : level === 2 ? item.kind.toUpperCase() : 'TASK'}</span>
      <strong>{item.title}</strong>
      {level >= 2 && item.description && <small>{item.description}</small>}
      {level === 3 && <small>{item.status} · {item.due_date || 'No date'}</small>}
      {data.isOrphan && level >= 2 && <small className="lattice-orphan-label">UNLINKED · ON THE RIM</small>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

function LineageEdge(props: EdgeProps<Edge>) {
  const [path] = getSmoothStepPath(props);
  return <BaseEdge path={path} markerEnd={props.markerEnd} style={props.style} />;
}

const nodeTypes = { semantic: SemanticNode };
const edgeTypes = { lineage: LineageEdge };

function LatticeCanvasInner({
  items,
  onLink,
}: {
  items: Item[];
  onLink: (childId: string, parentId: string) => Promise<void>;
}) {
  const initial = useMemo(() => buildLatticeGraph(items), [items]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges);
  const { fitView } = useReactFlow();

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
    void fitView({ duration: 200, padding: 0.2 });
  }, [fitView]);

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
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={connect}
          onNodeDoubleClick={flyToNode}
          fitView
          minZoom={0.15}
          maxZoom={4}
          onlyRenderVisibleElements
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--line-2)" />
          <Controls />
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
      <div className="lattice-footnote">Four semantic zoom levels: Ambitions → Goals → Projects → Tasks. Orphans stay visible on the outer rim until you connect them.</div>
    </section>
  );
}

export default function LatticeCanvas(props: {
  items: Item[];
  onLink: (childId: string, parentId: string) => Promise<void>;
}) {
  return (
    <ReactFlowProvider>
      <LatticeCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
