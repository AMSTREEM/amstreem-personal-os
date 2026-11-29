import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { getRelatedLensIds } from '../modules/context-lens/relations';

type LensLine = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: 'ambition' | 'conflict' | 'related';
};

type LensState = { active: boolean; selected: string | null; clearTarget: () => void; selectTarget: (id: string) => void };
const noop = () => {};
const LensContext = createContext<LensState>({ active: false, selected: null, clearTarget: noop, selectTarget: noop });

const targetFromPoint = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-lens-target]') ?? null;

export function ContextLensProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [lines, setLines] = useState<LensLine[]>([]);
  const activeRef = useRef(false);
  const altTimer = useRef<number | null>(null);
  const touchTimer = useRef<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const touchTarget = useRef<string | null>(null);

  const selectTarget = useCallback((id: string) => {
    activeRef.current = true;
    setSelected(id);
    setActive(true);
  }, []);

  const clearLens = useCallback(() => {
    if (altTimer.current !== null) window.clearTimeout(altTimer.current);
    if (touchTimer.current !== null) window.clearTimeout(touchTimer.current);
    altTimer.current = null;
    touchTimer.current = null;
    touchTarget.current = null;
    activeRef.current = false;
    setActive(false);
    setSelected(null);
  }, []);

  useEffect(() => {
    const activate = (id: string | null) => {
      if (!id) return;
      activeRef.current = true;
      setSelected(id);
      setActive(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Alt' || event.repeat || !event.altKey || altTimer.current !== null) return;
      altTimer.current = window.setTimeout(() => {
        const target = targetFromPoint(pointer.current.x, pointer.current.y);
        activate(target?.dataset.lensTarget ?? null);
      }, 250);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt') clearLens();
    };
    const onPointerMove = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      if (activeRef.current && event.pointerType !== 'touch') {
        setSelected(targetFromPoint(event.clientX, event.clientY)?.dataset.lensTarget ?? null);
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element | null)?.closest<HTMLElement>('[data-lens-target]');
      if (target?.dataset.lensTarget) activate(target.dataset.lensTarget);
    };
    const onPointerDown = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      if (event.pointerType !== 'touch') return;
      const target = targetFromPoint(event.clientX, event.clientY);
      const id = target?.dataset.lensTarget;
      if (!id) return;
      touchTarget.current = id;
      touchTimer.current = window.setTimeout(() => activate(touchTarget.current), 400);
    };
    const onPointerUp = () => {
      if (touchTimer.current !== null) window.clearTimeout(touchTimer.current);
      touchTimer.current = null;
      touchTarget.current = null;
      if (activeRef.current) clearLens();
      if (altTimer.current !== null) {
        window.clearTimeout(altTimer.current);
        altTimer.current = null;
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clearLens();
    };
    const onBlur = () => clearLens();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('keydown', onEscape);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('click', onClick);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('keydown', onEscape);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('click', onClick);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onBlur);
      clearLens();
      document.documentElement.classList.remove('lens-active');
    };
  }, [clearLens]);

  useEffect(() => {
    document.documentElement.classList.toggle('lens-active', active);
    if (!active || !selected) {
      setLines([]);
      return;
    }

    const source = document.querySelector<HTMLElement>(
      '[data-lens-target="' + CSS.escape(selected) + '"]',
    );
    if (!source) {
      setLines([]);
      return;
    }

    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-lens-target]'));
    const relatedIds = new Set(getRelatedLensIds(
      elements.map((element) => ({
        id: element.dataset.lensTarget ?? '',
        parentId: element.dataset.lensParent || null,
      })),
      selected,
    ));
    const related = elements.filter((element) => relatedIds.has(element.dataset.lensTarget ?? ''));

    source.setAttribute('data-lens-focus', 'true');
    related.forEach((element) => element.setAttribute('data-lens-related', 'true'));
    const sourceBox = source.getBoundingClientRect();
    setLines(related.map((element) => {
      const box = element.getBoundingClientRect();
      const tone: LensLine['tone'] = element.dataset.lensRelation === 'conflict'
        ? 'conflict'
        : source.dataset.lensKind === 'goal' || element.dataset.lensKind === 'goal'
          ? 'ambition'
          : 'related';
      return {
        id: element.dataset.lensTarget ?? '',
        x1: sourceBox.left + sourceBox.width / 2,
        y1: sourceBox.top + sourceBox.height / 2,
        x2: box.left + box.width / 2,
        y2: box.top + box.height / 2,
        tone,
      };
    }));

    return () => {
      source.removeAttribute('data-lens-focus');
      related.forEach((element) => element.removeAttribute('data-lens-related'));
    };
  }, [active, selected]);

  return (
    <LensContext.Provider value={{ active, selected, clearTarget: clearLens, selectTarget }}>
      {children}
      {active && <div className="lens-dim" aria-hidden="true" />}
      {active && (
        <svg className="lens-overlay" aria-hidden="true">
          {lines.map((line) => (
            <line
              key={line.id}
              className={'lens-line lens-line-' + line.tone}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
            />
          ))}
        </svg>
      )}
      {active && <div className="lens-hint" role="status">CONTEXT LENS · RELEASE ALT TO CLOSE</div>}
    </LensContext.Provider>
  );
}

export function useLensTarget() {
  return useContext(LensContext);
}
