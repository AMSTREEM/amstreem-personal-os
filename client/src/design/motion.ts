export const atlasMotion = {
  spring: {
    snap: { type: 'spring' as const, stiffness: 520, damping: 38 },
    soft: { type: 'spring' as const, stiffness: 260, damping: 30 },
    slow: { type: 'spring' as const, stiffness: 120, damping: 24 }
  },
  ease: { out: [0.16, 1, 0.3, 1] as const },
  duration: { fast: 0.12, base: 0.2, slow: 0.32, scene: 0.56 },
  reduced: { duration: 0.12, ease: 'linear' as const }
} as const;
export type AtlasMotionTokens = typeof atlasMotion;
export function motionFor(preference: 'full' | 'reduced' | 'system' = 'system') {
  const reduced = preference === 'reduced' || (preference === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return reduced ? { duration: atlasMotion.reduced.duration, ease: atlasMotion.reduced.ease } : atlasMotion.spring;
}
