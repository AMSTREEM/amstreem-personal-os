export type SemanticZoomLevel = 0 | 1 | 2 | 3;

/** Blueprint §4.1 / §16: exact semantic zoom thresholds. */
export const levelForZoom = (z: number): SemanticZoomLevel =>
  z < 0.35 ? 0 : z < 0.8 ? 1 : z < 1.8 ? 2 : 3;

export const LATTICE_ZOOM = { min: 0.15, max: 4, ambition: 0.35, goals: 0.8, projects: 1.8 } as const;
export const LATTICE_CROSSFADE_MS = 200;
export const LATTICE_RENDER_MARGIN = 0.2;

export function attentionMass(last30Days: number[]): number {
  const weighted = last30Days.reduce((sum, value, index) => sum + Math.max(0, value) * (index + 1), 0);
  return Math.max(120, Math.min(220, 120 + Math.sqrt(weighted) * 5));
}
