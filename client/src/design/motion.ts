import type { Transition } from 'motion/react';
import { getAtlasMotionPreference } from './theme';

export const atlasMotion = {
  spring: {
    snap: { type: 'spring', stiffness: 420, damping: 34 },
    snappy: { type: 'spring', stiffness: 420, damping: 34 },
    soft: { type: 'spring', stiffness: 260, damping: 28 },
    slow: { type: 'spring', stiffness: 520, damping: 22 }
  },
  ease: { out: [0.16, 1, 0.3, 1] as const },
  duration: { fast: 0.12, base: 0.2, slow: 0.32, scene: 0.56 },
  reduced: { duration: 0.12, ease: 'linear' as const }
} as const;
export type AtlasMotionTokens = typeof atlasMotion;
export function motionFor(preference: 'full' | 'reduced' | 'system' | 'off' = getAtlasMotionPreference()): Transition {
  const systemReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const reduced = preference === 'reduced' || preference === 'off' || preference !== 'full' && systemReduced;
  return reduced ? atlasMotion.reduced : atlasMotion.spring.soft;
}
