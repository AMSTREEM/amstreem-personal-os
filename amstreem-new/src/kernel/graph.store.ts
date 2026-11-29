import {create} from 'zustand';
export type GraphEntity={id:string;user_id:string;kind:string;title:string;body:Record<string,unknown>;created_at:string;archived_at?:string|null};
export type GraphEdge={id:string;src:string;dst:string;type:string;weight:number};
type GraphState={entities:GraphEntity[];edges:GraphEdge[];asOf:string|null;setGraph:(entities:GraphEntity[],edges:GraphEdge[])=>void;setAsOf:(value:string|null)=>void;upsertEntity:(entity:GraphEntity)=>void;upsertEdge:(edge:GraphEdge)=>void;clear:()=>void};
export const useGraphStore=create<GraphState>((set)=>({entities:[],edges:[],asOf:null,setGraph:(entities,edges)=>set({entities,edges}),setAsOf:asOf=>set({asOf}),upsertEntity:entity=>set(s=>({entities:[...s.entities.filter(x=>x.id!==entity.id),entity]})),upsertEdge:edge=>set(s=>({edges:[...s.edges.filter(x=>x.id!==edge.id),edge]})),clear:()=>set({entities:[],edges:[],asOf:null})}));
export const levelForZoom=(z:number):0|1|2|3=>z<0.35?0:z<0.8?1:z<1.8?2:3;
