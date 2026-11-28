export type ThreadNode={id:string;parent_id:string|null;role:'user'|'assistant'|'decision';content:string;context?:unknown[];created_at?:string};
export function buildBranch(nodes:ThreadNode[],parentId:string|null,userNode:ThreadNode,assistantNode:ThreadNode):ThreadNode[];
export function getThreadPath(nodes:ThreadNode[],nodeId:string):ThreadNode[];
export function getBranches(nodes:ThreadNode[],nodeId:string):ThreadNode[];
export function listContext<T extends {id:string}>(claims:T[]):T[];
export function makeDecisionClaim(decision:string,reviewDate:string):{text:string;state:'confirmed';review_after:string;source:Record<string,string>};
