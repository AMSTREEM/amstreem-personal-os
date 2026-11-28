import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";

const allowedStates = new Set(["suspected","observed","recommended"]);
const json = (status:number, body:unknown) => new Response(JSON.stringify(body), {
  status, headers:{"content-type":"application/json","cache-control":"no-store"}
});

Deno.serve(async (req:Request) => {
  if (req.method !== "POST") return json(405,{error:"method_not_allowed"});
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json(401,{error:"unauthorized"});
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !anonKey) return json(500,{error:"gateway_not_configured"});

  // Forward the caller's JWT; never use the service-role key for claim writes.
  const supabase = createClient(url, anonKey, {
    global:{headers:{Authorization:authorization}},
    auth:{persistSession:false,autoRefreshToken:false}
  });
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError || !user) return json(401,{error:"invalid_session"});

  const declaredLength=Number(req.headers.get("content-length") ?? "0");
  if(declaredLength>131072) return json(413,{error:"payload_too_large"});
  let rawBody:string;
  try { rawBody=await req.text(); } catch { return json(400,{error:"invalid_body"}); }
  if(rawBody.length>131072) return json(413,{error:"payload_too_large"});
  let input:Record<string,unknown>;
  try { input=JSON.parse(rawBody); } catch { return json(400,{error:"invalid_json"}); }
  if(!input || typeof input!=="object" || Array.isArray(input)) return json(400,{error:"invalid_payload"});
  const rawClaims=Array.isArray(input.claims)?input.claims:[];
  const rawProposals=Array.isArray(input.proposals)?input.proposals:[];
  if(rawClaims.length>40 || rawProposals.length>20) return json(413,{error:"payload_too_large"});
  const claims=[];
  for(const item of rawClaims){
    if(!item || typeof item!=="object") return json(400,{error:"invalid_claim"});
    const c=item as Record<string,unknown>;
    if(typeof c.text!=="string" || !c.text.trim() || c.text.length>4000) return json(400,{error:"invalid_claim_text"});
    if(typeof c.state!=="string" || !allowedStates.has(c.state)) return json(403,{error:"ai_claim_state_forbidden"});
    if(c.entity_id!==undefined && c.entity_id!==null && typeof c.entity_id!=="string") return json(400,{error:"invalid_entity_id"});
    const confidence=c.confidence===undefined?null:Number(c.confidence);
    if(confidence!==null && (!Number.isFinite(confidence)||confidence<0||confidence>1)) return json(400,{error:"invalid_confidence"});
    claims.push({user_id:user.id,entity_id:c.entity_id??null,text:c.text.trim(),state:c.state,
      confidence,source:{kind:"ai_gateway"}});
  }
  const proposals=[];
  for(const item of rawProposals){
    if(!item || typeof item!=="object") return json(400,{error:"invalid_proposal"});
    const p=item as Record<string,unknown>;
    if(typeof p.kind!=="string" || !p.kind.trim() || p.kind.length>80) return json(400,{error:"invalid_proposal_kind"});
    const payload=p.payload&&typeof p.payload==="object"&&!Array.isArray(p.payload)?p.payload:{};
    const diff=p.diff&&typeof p.diff==="object"&&!Array.isArray(p.diff)?p.diff:{};
    if(JSON.stringify(payload).length>16000 || JSON.stringify(diff).length>16000) return json(413,{error:"proposal_too_large"});
    proposals.push({user_id:user.id,kind:p.kind.trim(),payload,diff,reason_claim_id:typeof p.reason_claim_id==="string"?p.reason_claim_id:null,
      risk:["low","medium","high"].includes(String(p.risk))?String(p.risk):"medium",status:"pending"});
  }
  if(claims.length){
    const {error}=await supabase.from("claims").insert(claims);
    if(error) return json(400,{error:"claim_write_rejected"});
  }
  if(proposals.length){
    const {error}=await supabase.from("proposals").insert(proposals);
    if(error) return json(400,{error:"proposal_write_rejected"});
  }
  return json(200,{ok:true,claims_written:claims.length,proposals_written:proposals.length});
});
