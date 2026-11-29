export const motionTokens={spring:{snap:{stiffness:520,damping:38},soft:{stiffness:260,damping:30},slow:{stiffness:120,damping:24}},easeOut:'cubic-bezier(0.16,1,0.3,1)',duration:{fast:120,base:200,slow:320,scene:560}} as const;
export type MotionPreference='full'|'reduced'|'off';
export function durationForMotion(value:number,preference:MotionPreference='full'){return preference==='off'?0:preference==='reduced'?120:value;}
export function prefersReducedMotion(){return typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;}
