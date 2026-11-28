import { create } from 'zustand';
import type { SupabaseClient } from '@supabase/supabase-js';
export type EpistemicState='confirmed'|'known'|'observed'|'suspected'|'recommended';
export type GraphEntity={id:string;user_id:string;kind:string;title:string;body:Record<string,unknown>;created_at:string;archived_at:string|null;source_table?:string;source_id?:string};
export type GraphEdge={id:string;user_id:string;src:string;dst:string;type:string;weight:number};
export type GraphClaim={id:string;user_id:string;entity_id:string|null;text:string;state:EpistemicState;valid_from:string;valid_to:string|null;recorded_at:string;review_after:string|null;superseded_by:string|null};
type GraphState={entities:GraphEntity[];edges:GraphEdge[];claims:GraphClaim[];selectedEntityId:string|null;asOf:string|null;loading:boolean;error:string|null;
 setGraph:(data:{entities?:GraphEntity[];edges?:GraphEdge[];claims?:GraphClaim[]})=>void;
 setSelectedEntity:(id:string|null)=>void;setAsOf:(value:string|null)=>void;setLoading:(value:boolean)=>void;setError:(value:string|null)=>void;
 loadGraph:(client:SupabaseClient)=>Promise<void>;importLegacyConfirmedMemories:(client:SupabaseClient)=>Promise<number>;confirmClaim:(client:SupabaseClient,claimId:string)=>Promise<boolean>;reset:()=>void};
const initial={entities:[],edges:[],claims:[],selectedEntityId:null,asOf:null,loading:false,error:null};
export const useGraphStore=create<GraphState>()((set,get)=>({
 ...initial,
 setGraph:(data)=>set((state)=>({entities:data.entities??state.entities,edges:data.edges??state.edges,claims:data.claims??state.claims,error:null})),
 setSelectedEntity:(selectedEntityId)=>set({selectedEntityId}),setAsOf:(asOf)=>set({asOf}),setLoading:(loading)=>set({loading}),setError:(error)=>set({error}),
 loadGraph:async(client)=>{
  set({loading:true,error:null});
  const asOf=get().asOf;
  const [entityResult,edgeResult,claimResult]=await Promise.all([
   client.from('entities_v').select('*').order('created_at',{ascending:false}),
   client.from('edges').select('id,user_id,src,dst,type,weight'),
   asOf?client.rpc('claims_as_of',{p_at:asOf}):client.from('claims').select('*').is('deleted_at',null)
  ]);
  const error=entityResult.error??edgeResult.error??claimResult.error;
  if(error){set({loading:false,error:error.message});return;}
  set({entities:(entityResult.data??[]) as GraphEntity[],edges:(edgeResult.data??[]) as GraphEdge[],claims:(claimResult.data??[]) as GraphClaim[],loading:false,error:null});
 },
 confirmClaim:async(client,claimId)=>{
  const {error}=await client.rpc('confirm_claim',{p_claim_id:claimId});
  if(error){set({error:error.message});return false;}
  await get().loadGraph(client);
  return true;
 },
 importLegacyConfirmedMemories:async(client)=>{
  const {data,error}=await client.rpc('import_legacy_confirmed_memory_claims');
  if(error){set({error:error.message});return 0;}
  await get().loadGraph(client);
  return Number(data??0);
 },
 reset:()=>set(initial)
}));
export const selectVisibleClaims=(state:GraphState)=>state.claims.filter((claim)=>
 (!state.asOf||(claim.valid_from<=state.asOf&&(!claim.valid_to||claim.valid_to>state.asOf)))&&
 (!state.selectedEntityId||claim.entity_id===state.selectedEntityId));
