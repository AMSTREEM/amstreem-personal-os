import { Clock3, Orbit } from 'lucide-react';
import { Ink } from '../design/primitives';

type Task = { id: string; title: string; due_date: string | null; priority: 'low' | 'normal' | 'high'; status: string };
type Block = { id: string; title: string; start_time: string; end_time: string; category: string; recurring: boolean };
const time = (value: string) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date('2000-01-01T' + value.slice(0, 5) + ':00'));
const minutes = (value: string) => {
  const [hours, mins] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + mins;
};

export default function GravityWell({
  tasks,
  schedule,
  scheduledMinutes,
  nextBlocks,
  morningRead,
  onComplete,
}: {
  tasks: Task[];
  schedule: Block[];
  scheduledMinutes: number;
  nextBlocks: Block[];
  morningRead: string;
  onComplete?: (task: Task) => void;
}) {
  const circumference = 289;
  let accumulated = 0;
  const segments = schedule.map((block, index) => {
    const duration = Math.max(0, minutes(block.end_time) - minutes(block.start_time));
    const length = Math.min(circumference, duration / 480 * circumference);
    const offset = accumulated / 480 * circumference;
    accumulated += duration;
    return { id: block.id, index, length, offset };
  });
  const hours = (scheduledMinutes / 60).toFixed(1);
  const overflow = Math.max(0, scheduledMinutes - 480);
  const overflowLength = Math.min(circumference, overflow / 480 * circumference);

  return (
    <section className="gravity-well">
      <div className="gravity-well-main">
        <div className={scheduledMinutes > 480 ? 'budget-ring over-budget' : 'budget-ring'}>
          <svg viewBox="0 0 112 112" role="img" aria-label={hours + ' scheduled hours against an eight hour planning guide, split across ' + schedule.length + ' blocks'}>
            <circle className="budget-track" cx="56" cy="56" r="46" />
            {segments.map((segment) => (
              <circle
                key={segment.id}
                className={'budget-segment budget-segment-' + (segment.index % 4)}
                cx="56"
                cy="56"
                r="46"
                style={{ strokeDasharray: segment.length + ' ' + (circumference - segment.length), strokeDashoffset: -segment.offset }}
              />
            ))}
            {overflowLength > 0 && <circle className="budget-overflow" cx="56" cy="56" r="52" style={{ strokeDasharray: overflowLength + ' ' + (circumference - overflowLength) }} />}
          </svg>
          <div><strong>{hours}</strong><span>HOURS PLANNED</span><small>{scheduledMinutes > 480 ? 'OVER THE 8H GUIDE' : '8H SOFT GUIDE'}</small></div>
        </div>
        <div className="gravity-well-copy">
          <span className="kicker">OBSERVED · GRAVITY WELL</span>
          <h3>Your attention, gently arranged.</h3>
          <p>The centre item has the strongest combination of timing, stated priority, connection and time waiting. A planning aid, not an instruction.</p>
          <div className="gravity-orbits">
            {tasks.slice(0, 5).map((task, index) => (
              <div className={'gravity-orbit orbit-' + index} key={task.id}>
                <span>{index === 0 ? 'CENTRE' : 'ORBIT ' + index}</span>
                <strong>{task.title}</strong>
                {index === 0 && onComplete && <button type="button" onClick={() => onComplete(task)}>Prepare completion</button>}
              </div>
            ))}
            {!tasks.length && <p className="gravity-empty">Nothing is pulling at your attention. Rest counts.</p>}
          </div>
        </div>
      </div>
      <div className="next-three-hours">
        <span className="kicker"><Clock3 size={11} /> NEXT THREE HOURS</span>
        {nextBlocks.length ? nextBlocks.slice(0, 3).map((block) => (
          <div key={block.id}><strong>{block.title}</strong><span>{time(block.start_time)} – {time(block.end_time)}</span></div>
        )) : <p>No scheduled blocks in the next three hours.</p>}
      </div>
      <div className="morning-read">
        <span className="kicker"><Orbit size={11} /> MORNING READ</span>
        <Ink state="observed" source="Your saved schedule">{morningRead}</Ink>
      </div>
    </section>
  );
}
