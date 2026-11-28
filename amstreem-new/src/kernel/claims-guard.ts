export type AiClaimState='known'|'observed'|'suspected'|'recommended';
export function assertAiClaimState(state:string):asserts state is AiClaimState{if(state==='confirmed')throw new Error('AI cannot create confirmed claims. Confirmation must come from an authenticated user action.');if(!['known','observed','suspected','recommended'].includes(state))throw new Error('Unsupported claim state.');}
