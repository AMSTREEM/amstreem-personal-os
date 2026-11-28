export type MemoryClaim = {
 id:string; user_id:string; entity_id:string|null; text:string;
 state:'confirmed'|'known'|'observed'|'suspected'|'recommended';
 source:Record<string,unknown>; confidence:number|null;
 valid_from:string; valid_to:string|null; recorded_at:string;
 review_after:string|null; superseded_by:string|null;
};
export function getMemoryChanges(claims:MemoryClaim[],now?:Date):string[];
export function claimsAt(claims:MemoryClaim[],at:string):MemoryClaim[];
export function diffClaims(before:MemoryClaim[],after:MemoryClaim[]):{added:MemoryClaim[];removed:MemoryClaim[]};
export function buildDensityTicks(claims:MemoryClaim[],changes:string[]):{date:string;count:number;height:number}[];
