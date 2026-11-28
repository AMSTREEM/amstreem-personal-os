import * as React from 'react';
import * as Popover from '@radix-ui/react-popover';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import './ink.css';

export type InkState = 'confirmed' | 'known' | 'observed' | 'suspected' | 'recommended';
export type InkSource = 'conversation' | 'task data' | 'import' | string;

const GLYPH: Record<InkState, string> = {
  confirmed: '◉', known: '○', observed: '◍', suspected: '◌', recommended: '›'
};

type InkProps = {
  state: InkState;
  source?: InkSource;
  recordedAt?: string | Date;
  confidence?: number;
  onConfirm?: () => void;
  onCorrect?: () => void;
  onForget?: () => void;
  onReject?: () => void;
  children: React.ReactNode;
  className?: string;
};

export function Ink({
  state, source = 'conversation', recordedAt, confidence,
  onConfirm, onCorrect, onForget, onReject, children, className = ''
}: InkProps) {
  const [animation, setAnimation] = React.useState<'confirming' | 'rejecting' | null>(null);
  const [open, setOpen] = React.useState(false);
  const hoverTimer = React.useRef<number | undefined>(undefined);
  const reduced = useReducedMotion();
  const busy = animation !== null;
  const dateLabel = recordedAt
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format((recordedAt instanceof Date ? recordedAt : new Date(recordedAt)))
    : 'Date not recorded';
  const confidenceLabel = typeof confidence === 'number' && Number.isFinite(confidence)
    ? `${Math.round(Math.max(0, Math.min(1, confidence)) * 100)}%`
    : '—';

  const clearHoverTimer = () => { if (hoverTimer.current !== undefined) window.clearTimeout(hoverTimer.current); };
  const openFromHover = () => { clearHoverTimer(); setOpen(true); };
  const closeAfterHover = () => { clearHoverTimer(); hoverTimer.current = window.setTimeout(() => setOpen(false), 140); };
  const confirm = () => {
    if (busy || state !== 'suspected' || !onConfirm) return;
    setOpen(false);
    setAnimation('confirming');
    window.setTimeout(() => { setAnimation(null); onConfirm(); }, reduced ? 0 : 240);
  };
  const reject = () => {
    if (busy || state !== 'suspected' || !(onReject || onForget)) return;
    setOpen(false);
    setAnimation('rejecting');
    window.setTimeout(() => { setAnimation(null); (onReject || onForget)?.(); }, reduced ? 0 : 220);
  };

  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild>
      <motion.span
        className={`am-ink am-ink--${state} ${className}`}
        data-state={state}
        data-animation={animation || undefined}
        tabIndex={0}
        role="group"
        aria-label={`${state} statement`}
        onPointerEnter={openFromHover}
        onPointerLeave={closeAfterHover}
        onFocus={openFromHover}
        whileHover={reduced ? undefined : { y: -0.5 }}
        transition={{ duration: 0.12 }}
      >
        <span className="am-ink__glyph" aria-hidden="true">{GLYPH[state]}</span>
        <span className="am-ink__text">{children}</span>
        {state === 'observed' && <span className="am-ink__data-chip">DATA</span>}
        {state === 'recommended' && <span className="am-ink__proposal-frame" aria-hidden="true"/>}
        {state === 'confirmed' && <span className="am-ink__check" aria-label="Verified">✓</span>}
        <AnimatePresence>
          {animation === 'confirming' && <motion.span className="am-ink__wipe" aria-hidden="true" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: reduced ? 0 : 0.24, ease: 'linear' }} />}
          {animation === 'rejecting' && <motion.span className="am-ink__dissolve" aria-hidden="true" initial={{ opacity: 1, filter: 'blur(0px)', scale: 1 }} animate={{ opacity: 0, filter: 'blur(8px)', scale: 0.96 }} transition={{ duration: reduced ? 0 : 0.22 }} />}
        </AnimatePresence>
      </motion.span>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="am-ink-provenance" sideOffset={8} align="start" onPointerEnter={clearHoverTimer} onPointerLeave={closeAfterHover} onOpenAutoFocus={event => event.preventDefault()}>
        <div className="am-ink-provenance__heading">PROVENANCE <span>{state.toUpperCase()}</span></div>
        <dl>
          <div><dt>Source</dt><dd>{source}</dd></div>
          <div><dt>Recorded</dt><dd>{dateLabel}</dd></div>
          <div><dt>Confidence</dt><dd className="am-ink-provenance__mono">{confidenceLabel}</dd></div>
        </dl>
        {state === 'suspected' && <div className="am-ink-provenance__actions">
          {onConfirm && <button type="button" onClick={confirm} disabled={busy}>Confirm</button>}
          {onCorrect && <button type="button" onClick={() => { setOpen(false); onCorrect(); }}>Correct</button>}
          {(onForget || onReject) && <button type="button" className="is-danger" onClick={reject} disabled={busy}>Forget</button>}
        </div>}
        <Popover.Arrow className="am-ink-provenance__arrow"/>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
