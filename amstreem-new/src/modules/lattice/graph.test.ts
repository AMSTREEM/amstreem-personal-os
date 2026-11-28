import {describe,expect,it} from 'vitest';
import {buildLatticeGraph,type LatticeItem} from './graph';
const item=(n:number,kind:'goal'|'project'|'task',parent_id:string|null=null):LatticeItem=>({id:'n'+n,user_id:'u',parent_id,kind,title:'Node '+n,description:'',status:'active',due_date:null,priority:'normal',created_at:'2026-01-01'});
describe('Lattice graph builder',()=>{
 it('builds 1,500 nodes and preserves parent edges',()=>{const items=[item(0,'goal'),...Array.from({length:499},(_,i)=>item(i+1,'project','n0')),...Array.from({length:1000},(_,i)=>item(i+500,'task','n1'))];const start=performance.now();const graph=buildLatticeGraph(items);const elapsed=performance.now()-start;expect(graph.nodes).toHaveLength(1500);expect(graph.edges.length).toBeGreaterThan(0);expect(elapsed).toBeLessThan(500);});
 it('keeps orphan nodes visible without inventing an edge',()=>{const graph=buildLatticeGraph([item(1,'task','missing')]);expect(graph.nodes).toHaveLength(1);expect(graph.edges).toHaveLength(0);});
});
