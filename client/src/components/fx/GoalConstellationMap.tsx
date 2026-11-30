import { useMemo, useState } from 'react';

type GoalNode = { id: number; title: string };
type ProjectNode = { id: number; title: string; goal_id: number | null; milestones?: { id: number; title: string; completed: number }[] };
type Point = { x: number; y: number };
function emitSelection(kind: 'goal'|'project', id: number) {
  window.dispatchEvent(new CustomEvent('atlas:constellation-select', { detail: { kind, id } }));
}
function activate(event: React.KeyboardEvent<SVGGElement>, kind: 'goal'|'project', id: number) {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emitSelection(kind, id); }
}

export function GoalConstellationMap({ goals, projects }: { goals: GoalNode[]; projects: ProjectNode[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const layout = useMemo(() => {
    const goalPoints = new Map<number, Point>();
    goals.forEach((goal, index) => goalPoints.set(goal.id, { x: 90 + ((index + 1) * 820 / (goals.length + 1)), y: 105 }));
    const projectPoints = new Map<number, Point>();
    projects.forEach((project, index) => projectPoints.set(project.id, { x: 90 + ((index + 1) * 820 / (projects.length + 1)), y: 290 }));
    return { goalPoints, projectPoints };
  }, [goals, projects]);
  const linkedProjects = projects.filter(project => project.goal_id && layout.goalPoints.has(project.goal_id));
  return <section className="atlas-goal-constellation" aria-label="Interactive goal constellation map">
    <div className="atlas-goal-constellation__head"><div><span className="eyebrow">THE LONG VIEW / CONNECTED WORK</span><h2>Your direction, made visible.</h2><p>Select a goal to inspect its linked progress, or a project to open its place in the work grid.</p></div><span>{goals.length} goals · {projects.length} projects</span></div>
    <svg className="atlas-goal-constellation__svg" viewBox="0 0 1000 500" role="group" aria-label="Goals connected to projects and project milestones">
      <defs>
        <radialGradient id="atlas-star-halo"><stop offset="0" stopColor="var(--accent-strong)" stopOpacity=".3"/><stop offset="1" stopColor="var(--accent-strong)" stopOpacity="0"/></radialGradient>
        <linearGradient id="atlas-filament"><stop offset="0" stopColor="var(--accent-strong)" stopOpacity=".65"/><stop offset="1" stopColor="var(--accent)" stopOpacity=".18"/></linearGradient>
      </defs>
      {linkedProjects.map(project => {
        const from = layout.goalPoints.get(project.goal_id!);
        const to = layout.projectPoints.get(project.id);
        if (!from || !to) return null;
        const key = 'goal-'+project.goal_id;
        const active = !hovered || hovered === key || hovered === 'project-'+project.id;
        return <path key={'link-'+project.id} className={'atlas-goal-filament '+(active?'is-lit':'')} d={`M ${from.x} ${from.y+24} C ${from.x} 210, ${to.x} 205, ${to.x} ${to.y-15}`} />;
      })}
      {projects.map(project => {
        const point = layout.projectPoints.get(project.id)!;
        const milestones = project.milestones || [];
        return <g key={'milestone-links-'+project.id}>
          {milestones.slice(0,4).map((milestone,index) => {
            const x = point.x + (index - (Math.min(milestones.length,4)-1)/2) * 26;
            const active = !hovered || hovered === 'project-'+project.id;
            return <path key={'m-link-'+milestone.id} className={'atlas-goal-filament atlas-goal-filament--milestone '+(active?'is-lit':'')} d={`M ${point.x} ${point.y+14} Q ${x} 365 ${x} 405`}/>;
          })}
        </g>;
      })}
      {goals.map(goal => {
        const point = layout.goalPoints.get(goal.id)!;
        const key = 'goal-'+goal.id, active = !hovered || hovered === key || projects.some(project => project.goal_id === goal.id && hovered === 'project-'+project.id);
        return <g key={goal.id} className={'atlas-goal-star '+(active?'is-lit':'')} role="button" tabIndex={0} aria-label={'Open goal '+goal.title} onMouseEnter={()=>setHovered(key)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(key)} onBlur={()=>setHovered(null)} onClick={()=>emitSelection('goal',goal.id)} onKeyDown={event=>activate(event,'goal',goal.id)}>
          <circle cx={point.x} cy={point.y} r="42" fill="url(#atlas-star-halo)"/>
          <path d={`M ${point.x} ${point.y-18} L ${point.x+5} ${point.y-5} L ${point.x+18} ${point.y} L ${point.x+5} ${point.y+5} L ${point.x} ${point.y+18} L ${point.x-5} ${point.y+5} L ${point.x-18} ${point.y} L ${point.x-5} ${point.y-5} Z`} className="atlas-goal-star__mark"/>
          <circle cx={point.x} cy={point.y} r="3" fill="var(--surface)"/>
          <text x={point.x} y={point.y+42} textAnchor="middle">{goal.title.length>22?goal.title.slice(0,20)+'…':goal.title}</text>
        </g>;
      })}
      {projects.map(project => {
        const point = layout.projectPoints.get(project.id)!;
        const key = 'project-'+project.id, active = !hovered || hovered === key || hovered === 'goal-'+project.goal_id;
        return <g key={project.id} className={'atlas-goal-project-node '+(active?'is-lit':'')} role="button" tabIndex={0} aria-label={'Open project '+project.title} onMouseEnter={()=>setHovered(key)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(key)} onBlur={()=>setHovered(null)} onClick={()=>emitSelection('project',project.id)} onKeyDown={event=>activate(event,'project',project.id)}>
          <circle cx={point.x} cy={point.y} r="16" className="atlas-goal-project-node__halo"/>
          <circle cx={point.x} cy={point.y} r="6" className="atlas-goal-project-node__mark"/>
          <text x={point.x} y={point.y+31} textAnchor="middle">{project.title.length>20?project.title.slice(0,18)+'…':project.title}</text>
          {(project.milestones||[]).slice(0,4).map((milestone,index)=>{
            const x=point.x+(index-(Math.min((project.milestones||[]).length,4)-1)/2)*26;
            return <g key={milestone.id} className={'atlas-goal-milestone-node '+(milestone.completed?'is-complete':'')}><rect x={x-4} y="401" width="8" height="8" transform={`rotate(45 ${x} 405)`}/></g>;
          })}
        </g>;
      })}
      {!goals.length && !projects.length && <text x="500" y="250" textAnchor="middle" className="atlas-goal-constellation__empty">Add a goal or project to begin your map.</text>}
    </svg>
    <div className="atlas-goal-constellation__legend"><span><i className="is-goal"/> Goal</span><span><i className="is-project"/> Project</span><span><i className="is-milestone"/> Milestone</span><span>Curved filaments show connected work</span></div>
  </section>;
}
