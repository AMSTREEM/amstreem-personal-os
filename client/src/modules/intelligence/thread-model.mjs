export function buildBranch(nodes,parentId,userNode,assistantNode){
 const existing=new Map(nodes.map(node=>[node.id,node]));
 if(parentId && !existing.has(parentId)) throw new Error('Cannot fork from a missing thread node');
 const parent=parentId??null;
 const user={...userNode,parent_id:parent};
 const assistant={...assistantNode,parent_id:user.id};
 return [...nodes,user,assistant];
}
export function getThreadPath(nodes,nodeId){
 const byId=new Map(nodes.map(node=>[node.id,node]));
 const path=[];let current=byId.get(nodeId);const seen=new Set();
 while(current){if(seen.has(current.id))throw new Error('Thread cycle detected');seen.add(current.id);path.push(current);current=current.parent_id?byId.get(current.parent_id):undefined;}
 return path.reverse();
}
export function getBranches(nodes,nodeId){
 return nodes.filter(node=>node.parent_id===nodeId);
}
export function listContext(claims){
 const unique=new Map();
 for(const claim of claims) unique.set(claim.id,claim);
 return [...unique.values()];
}
export function makeDecisionClaim(decision,reviewDate){
 if(!decision.trim())throw new Error('A decision is required');
 if(!reviewDate || !Number.isFinite(Date.parse(reviewDate)))throw new Error('Choose a valid review date');
 return {text:decision.trim(),state:'confirmed',review_after:new Date(reviewDate+'T23:59:00').toISOString(),source:{kind:'decision_frame',verified_by:'user'}};
}
