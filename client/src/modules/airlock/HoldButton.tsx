import React from 'react';
import { useHold } from './useHold';

export function HoldButton({ ms = 600, onComplete, onCancel, label = 'Hold to approve' }: {
  ms?: number; onComplete: () => void; onCancel?: () => void; label?: string;
}) {
  const { progress, handlers } = useHold(ms, onComplete);
  const previous = React.useRef(progress);
  React.useEffect(() => {
    if (previous.current > 0 && progress === 0) onCancel?.();
    previous.current = progress;
  }, [progress, onCancel]);
  return <button type="button" className="airlock-hold" style={{ '--hold-progress': progress, '--hold-fill': (progress * 100) + '%', '--hold-angle': (progress * 360) + 'deg' } as React.CSSProperties}
    {...handlers} aria-label={label + '. Hold for ' + ms + ' milliseconds.'} >
    <span className="airlock-hold__ring" role="progressbar" aria-label="Approval hold progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}/>
    <span>{progress >= 1 ? 'Approved' : progress > 0 ? 'Keep holding…' : label}</span>
  </button>;
}
