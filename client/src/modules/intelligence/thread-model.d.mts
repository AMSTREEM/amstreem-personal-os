export type ThreadNode={id:string;parent_id:string|null;role:'user'|'assistant'|'decision';content:string;context?:unknown[];metadata?:Record<string,unknown>;created_at:string};
export function buildBranch<T extends ThreadNode>(nodes:T[],parentId:string|null,userNode:T,assistantNode:T):T[];
export function getThreadPath<T extends ThreadNode>(nodes:T[],nodeId:string):T[];
export function getBranches<T extends ThreadNode>(nodes:T[],nodeId:string):T[];
export function listContext<T extends {id:string}>(claims:T[]):T[];
export function makeDecisionClaim(decision:string,reviewDate:string):{text:string;state:'confirmed';review_after:string;source:Record<string,string>};
