import {supabase} from '../lib/supabase';
export type ClaimState='confirmed'|'known'|'observed'|'suspected'|'recommended';
export type AiClaimState=Exclude<ClaimState,'confirmed'>;
export type ClaimInput={entity_id?:string|null;text:string;state:ClaimState;source?:Record<string,unknown>;confidence?:number|null;valid_from?:string;review_after?:string|null};
export function assertAiClaimState(state:string):asserts state is AiClaimState{if(state==='confirmed')throw new Error('AI cannot create confirmed claims. Confirmation must come from an authenticated user action.');if(!['known','observed','suspected','recommended'].includes(state))throw new Error('Unsupported claim state.');}
export async function insertAiClaim(userId:string,input:ClaimInput){assertAiClaimState(input.state);if(!supabase)throw new Error('Supabase is not configured.');return supabase.from('claims').insert({user_id:userId,entity_id:input.entity_id??null,text:input.text,state:input.state,source:input.source??{},confidence:input.confidence??null,valid_from:input.valid_from??new Date().toISOString(),review_after:input.review_after??null}).select('*').single();}
export async function confirmClaim(claimId:string){if(!supabase)throw new Error('Supabase is not configured.');return supabase.from('claims').update({state:'confirmed'}).eq('id',claimId).select('*').single();}
