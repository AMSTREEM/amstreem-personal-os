import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

export function useHold(ms: number, onComplete: () => void) {
  const callback = useRef(onComplete);
  const start = useRef(0);
  const frame = useRef<number | null>(null);
  const active = useRef(false);
  const completed = useRef(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => { callback.current = onComplete; }, [onComplete]);
  const cancelFrame = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  const tick = useCallback((now: number) => {
    if (!active.current || completed.current) return;
    const next = Math.min(1, (now - start.current) / ms);
    setProgress(next);
    if (next >= 1) {
      active.current = false;
      completed.current = true;
      cancelFrame();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(12);
      callback.current();
      return;
    }
    frame.current = requestAnimationFrame(tick);
  }, [ms]);
  const begin = useCallback(() => {
    if (active.current || completed.current) return;
    active.current = true;
    start.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  }, [tick]);
  const cancel = useCallback(() => {
    if (!active.current) return;
    active.current = false;
    cancelFrame();
    setProgress(0);
    completed.current = false;
  }, []);
  useEffect(() => () => { active.current = false; cancelFrame(); }, []);
  return {
    progress,
    handlers: {
      onPointerDown: (event: PointerEvent) => { if (event.button === 0) { event.currentTarget.setPointerCapture?.(event.pointerId); begin(); } },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onPointerLeave: cancel,
      onKeyDown: (event: KeyboardEvent) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) { event.preventDefault(); begin(); } },
      onKeyUp: (event: React.KeyboardEvent) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); cancel(); } },
      onBlur: cancel
    }
  };
}
