export type MemoryClaim = {
  id: string; user_id: string; entity_id: string | null; text: string;
  state: 'confirmed'|'known'|'observed'|'suspected'|'recommended';
  source: Record<string, unknown>; confidence: number | null;
  valid_from: string; valid_to: string | null; recorded_at: string;
  review_after: string | null; superseded_by: string | null;
};
export function getMemoryChanges(claims: MemoryClaim[], now = new Date()) {
  const floor = now.getTime() - 2 * 365.25 * 24 * 60 * 60 * 1000;
  const dates = new Set<number>([now.getTime()]);
  for (const claim of claims) {
    for (const raw of [claim.valid_from, claim.valid_to, claim.recorded_at]) {
      if (!raw) continue;
      const time = new Date(raw).getTime();
      if (Number.isFinite(time) && time >= floor && time <= now.getTime()) dates.add(time);
    }
  }
  return [...dates].sort((a,b)=>a-b).map(value=>new Date(value).toISOString());
}
export function claimsAt(claims: MemoryClaim[], at: string) {
  const time = new Date(at).getTime();
  return claims.filter(claim =>
    new Date(claim.valid_from).getTime() <= time &&
    (!claim.valid_to || new Date(claim.valid_to).getTime() > time) &&
    new Date(claim.recorded_at).getTime() <= time
  );
}
export function diffClaims(before: MemoryClaim[], after: MemoryClaim[]) {
  const oldById = new Map(before.map(claim=>[claim.id,claim]));
  const newById = new Map(after.map(claim=>[claim.id,claim]));
  return {
    added: after.filter(claim=>!oldById.has(claim.id)),
    removed: before.filter(claim=>!newById.has(claim.id)),
  };
}
export function buildDensityTicks(claims: MemoryClaim[], changes: string[]) {
  const counts = new Map<string,number>();
  for (const claim of claims) {
    for (const raw of [claim.valid_from,claim.valid_to,claim.recorded_at]) {
      if (!raw) continue;
      const day = new Date(raw).toISOString().slice(0,10);
      counts.set(day,(counts.get(day)||0)+1);
    }
  }
  const max = Math.max(1,...counts.values());
  return changes.map(date=>({date,count:counts.get(date.slice(0,10))||0,height:Math.max(3,Math.round(((counts.get(date.slice(0,10))||0)/max)*18))}));
}
