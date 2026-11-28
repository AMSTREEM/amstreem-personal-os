import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store",...cors}});
const canned=[
 {id:"mock-confirmed",text:"You explicitly chose to protect focused study time.",state:"confirmed",source:{kind:"conversation",label:"A decision you confirmed"},confidence:1,recorded_at:"2026-11-20T10:00:00.000Z"},
 {id:"mock-known",text:"You prefer concise, practical planning.",state:"known",source:{kind:"conversation",label:"Your stated preference"},confidence:0.98,recorded_at:"2026-11-21T10:00:00.000Z"},
 {id:"mock-observed",text:"Your current plan contains overlapping priorities.",state:"observed",source:{kind:"plan",label:"Plan activity"},confidence:0.86,recorded_at:"2026-11-22T10:00:00.000Z"},
 {id:"mock-suspected",text:"A shorter daily review may make the plan easier to maintain.",state:"suspected",source:{kind:"inference",label:"A possible pattern"},confidence:0.62,recorded_at:"2026-11-23T10:00:00.000Z"},
 {id:"mock-recommended",text:"Try one protected focus block before adding more tasks.",state:"recommended",source:{kind:"recommendation",label:"Suggested experiment"},confidence:0.74,recorded_at:"2026-11-24T10:00:00.000Z"}
];
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json(405,{error:"method_not_allowed"});
 const authorization=req.headers.get("Authorization");
 if(!authorization?.startsWith("Bearer "))return json(401,{error:"unauthorized"});
 const url=Deno.env.get("SUPABASE_URL");
 const key=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
 if(!url||!key)return json(500,{error:"mock_not_configured"});
 const client=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return json(401,{error:"invalid_session"});
 let input:Record<string,unknown>;
 try{input=await req.json();}catch{return json(400,{error:"invalid_json"});}
 const question=typeof input.question==="string"?input.question.trim():"";
 if(!question||question.length>4000)return json(400,{error:"invalid_question"});
 const claims=canned.map(item=>({...item,id:item.id+"-"+user.id.slice(0,8)}));
 return json(200,{mode:"mock",reply:"I’ve mapped your question against the available context. Here are the facts, observations, hypotheses and next-step recommendations I used. You can branch from this reply to explore another direction.",claims,used_claim_ids:claims.map(item=>item.id)});
});
