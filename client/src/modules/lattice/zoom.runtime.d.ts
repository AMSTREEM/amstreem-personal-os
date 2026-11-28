export type SemanticZoomLevel = 0 | 1 | 2 | 3;
export const LATTICE_ZOOM: Readonly<{min:0.15;max:4;ambition:0.35;goals:0.8;projects:1.8}>;
export const LATTICE_CROSSFADE_MS: 200;
export const LATTICE_RENDER_MARGIN: 0.2;
export function levelForZoom(z:number):SemanticZoomLevel;
export function attentionMass(last30Days:number[]):number;
