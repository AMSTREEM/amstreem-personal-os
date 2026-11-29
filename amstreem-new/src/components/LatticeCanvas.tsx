import { memo, useEffect, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import {
  addEdge, Background, BackgroundVariant, Controls, Handle, MiniMap, Panel, Position,
  ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow, useViewport,
} from '@xyflow/react';
import type { Connection, Node, NodeProps } from '@xyflow/react';
import { levelForZoom } from '../kernel/graph.store';
import { buildLatticeGraph, type LatticeItem, type LatticeNodeData } from '../modules/lattice/graph';

type Item = LatticeItem;
type NodeData = LatticeNodeData;
type Props = {
  items: Item[];
  onLink: (childId: string, parentId: string) => Promise<boolean>;
  onFocus?: (item: Item) => void;
};

const SemanticNode = memo(function SemanticNode({ data }: NodeProps<Node<NodeData>>) {
  const { zoom } = useViewport();
  const level = levelForZoom(zoom);
  const { item, progress, nextAction, blocker, lastTouched, isOrphan } = data;
  const circumference = 2 * Math.PI * 17;
  return (
    <div className={'lattice-node lattice-' + item.kind + ' lattice-level-' + level + (item.status === 'completed' ? ' complete' : '') + (isOrphan ? ' orphan' : '')}>
      <Handle type="target" position={Position.Top} />
      {item.kind === 'goal' && level === 1 && (
        <svg className="lattice-progress-ring" viewBox="0 0 42 42" aria-label={'Progress ' + Math.round(progress * 100) + '%'}>
          <circle className="lattice-progress-track" cx="21" cy="21" r="17" />
          <circle className="lattice-progress-value" cx="21" cy="21" r="17" style={{ strokeDasharray: circumference, strokeDashoffset: circumference * (1 - progress) }} />
        </svg>
      )}
      <span className="lattice-kind">{level === 0 ? 'AMBITION' : item.kind.toUpperCase()}</span>
      <strong>{item.title}</strong>
      {level >= 2 && item.kind === 'project' && nextAction && <small>NEXT · {nextAction}</small>}
      {level >= 2 && item.kind === 'project' && blocker && <small className="lattice-blocker">BLOCKER · {blocker}</small>}
      {level >= 2 && item.kind === 'project' && <small>TOUCHED · {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(lastTouched))}</small>}
      {level === 3 && item.kind === 'task' && <small>{item.status.toUpperCase()} · {item.due_date || 'NO DATE'}</small>}
      {isOrphan && <small className="lattice-attach-hint">ATTACH? · DRAG TO A PARENT</small>}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
});

const nodeTypes = { semantic: SemanticNode };

function LatticeFlow({ items, onLink, onFocus }: Props) {
  const initial = useMemo(() => buildLatticeGraph(items), [items]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges);
  const [linkError, setLinkError] = useState('');
  const flow = useReactFlow();

  useEffect(() => {
    setNodes(initial.nodes);
    setEdges(initial.edges);
  }, [initial, setNodes, setEdges]);

  const connect = async (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const parent = items.find((item) => item.id === connection.source);
    const child = items.find((item) => item.id === connection.target);
    if (!parent || !child) return;
    const allowed =
      (parent.kind === 'ambition' && child.kind === 'goal') ||
      (parent.kind === 'goal' && (child.kind === 'project' || child.kind === 'task')) ||
      (parent.kind === 'project' && child.kind === 'task');
    if (!allowed) {
      setLinkError('Connect ambitions to goals, goals to projects or tasks, and projects to tasks.');
      return;
    }
    try {
      const applied = await onLink(child.id, parent.id);
      if (!applied) {
        setLinkError('Link proposal sent to Airlock. It will appear in the Lattice after approval.');
        return;
      }
      setEdges((current) => addEdge({
        ...connection,
        type: 'smoothstep',
        style: { stroke: 'var(--accent-500)', strokeWidth: 1.5 },
      }, current));
      setLinkError('');
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : 'The relationship could not be saved.');
    }
  };

  const focusNode = (_event: MouseEvent, node: Node<NodeData>) => {
    flow.setCenter(node.position.x + 100, node.position.y + 50, { zoom: 1.8, duration: 700 });
    onFocus?.(node.data.item);
  };

  return (
    <section className="lattice-shell">
      <div className="lattice-topline">
        <div>
          <span className="kicker">PROJECTS · SEMANTIC MAP</span>
          <h3>Your life, connected.</h3>
          <p>Zoom from direction to the next action. Drag an unlinked item onto its parent to connect it.</p>
        </div>
        <div className="lattice-legend"><span>AMBITION / GOAL</span><span>PROJECT</span><span>TASK</span></div>
      </div>
      <div className="lattice-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={(connection) => void connect(connection)}
          onNodeDoubleClick={focusNode}
          fitView
          minZoom={0.15}
          maxZoom={4}
          onlyRenderVisibleElements
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--tx-2)" />
          <Controls />
          <MiniMap
            position="bottom-left"
            pannable
            zoomable
            nodeColor={(node) => {
              const data = node.data as NodeData | undefined;
              return data?.item.priority === 'high' ? 'var(--danger)' : data?.item.priority === 'low' ? 'var(--recommended)' : 'var(--observed)';
            }}
          />
          <Panel position="top-right">
            <div className="life-ring-label" aria-label="Life Ring areas">
              <span>LIFE RING</span>
              <i>Rest</i><i>Relationships</i><i>Recreation</i><i>Health</i>
            </div>
          </Panel>
        </ReactFlow>
        {!items.length && <div className="lattice-empty">Your existing goals, projects and tasks will appear here.</div>}
      </div>
      {linkError && <p className="lattice-link-error" role="alert">{linkError}</p>}
      <div className="lattice-footnote">Semantic zoom: ambitions → goals → projects → tasks. Orphans stay visible at the rim until you connect them. Double-click any node to fly to it and open its details.</div>
    </section>
  );
}

export default function LatticeCanvas(props: Props) {
  return <ReactFlowProvider><LatticeFlow {...props} /></ReactFlowProvider>;
}
