import { create } from 'zustand';

export type EpistemicState = 'confirmed' | 'known' | 'observed' | 'suspected' | 'recommended';
export type GraphEntity = { id:string; user_id:string; kind:string; title:string; body:Record<string,unknown>; created_at:string; archived_at:string|null };
export type GraphEdge = { id:string; user_id:string; src:string; dst:string; type:string; weight:number };
export type GraphClaim = { id:string; user_id:string; entity_id:string|null; text:string; state:EpistemicState; valid_from:string; valid_to:string|null; recorded_at:string; review_after:string|null; superseded_by:string|null };
type GraphState = {
  entities:GraphEntity[]; edges:GraphEdge[]; claims:GraphClaim[];
  selectedEntityId:string|null; asOf:string|null; loading:boolean; error:string|null;
  setGraph:(data:{entities?:GraphEntity[];edges?:GraphEdge[];claims?:GraphClaim[]})=>void;
  setSelectedEntity:(id:string|null)=>void; setAsOf:(value:string|null)=>void;
  setLoading:(value:boolean)=>void; setError:(value:string|null)=>void; reset:()=>void;
};
const initial = {entities:[],edges:[],claims:[],selectedEntityId:null,asOf:null,loading:false,error:null};
export const useGraphStore=create<GraphState>()((set)=>({
  ...initial,
  setGraph:(data)=>set((state)=>({
    entities:data.entities??state.entities,edges:data.edges??state.edges,claims:data.claims??state.claims,error:null
  })),
  setSelectedEntity:(selectedEntityId)=>set({selectedEntityId}),
  setAsOf:(asOf)=>set({asOf}),
  setLoading:(loading)=>set({loading}),
  setError:(error)=>set({error}),
  reset:()=>set(initial)
}));
export const selectVisibleClaims=(state:GraphState)=>state.claims.filter((claim)=>
  (!state.asOf || (claim.valid_from<=state.asOf && (!claim.valid_to || claim.valid_to>state.asOf))) &&
  (!state.selectedEntityId || claim.entity_id===state.selectedEntityId)
);
