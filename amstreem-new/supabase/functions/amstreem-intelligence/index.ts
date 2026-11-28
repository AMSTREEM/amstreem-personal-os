import {createClient} from 'npm:@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization');
 if(!url||!key||!auth)return json({error:'Authenticated session required'},401);
 const client=createClient(url,key,{global:{headers:{Authorization:auth}},db:{schema:'amstreem'}});
 const {data:userData,error:userError}=await client.auth.getUser();
 if(userError||!userData.user)return json({error:'Session could not be verified'},401);
 let body:{messages?:{role:string;content:string}[]};
 try{body=await req.json();}catch{return json({error:'Invalid JSON body'},400);}
 const messages=Array.isArray(body.messages)?body.messages.slice(-24):[];
 if(!messages.length||messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>5000))return json({error:'A valid thread is required'},400);
 const lastUser=[...messages].reverse().find(m=>m.role==='user');
 if(!lastUser)return json({error:'A user message is required'},400);
 const {data:memories}=await client.from('memories').select('content,memory_type').eq('user_id',userData.user.id).order('updated_at',{ascending:false}).limit(5);
 const contextCount=memories?.length||0;
 return json({
  mock:true,
  answer:'This is Amstreem’s authenticated mock Intelligence response. It does not call an external model.\n\nFor “'+lastUser.content.slice(0,180)+'”, begin by separating direct observations from interpretations. Identify what you still need to verify, then choose a small, reversible next step.\n\n'+(contextCount?'Your saved context is available to the future provider integration ('+contextCount+' recent memories found), but this mock does not infer facts from it.':'No saved memories were attached to this mock response.')+'\n\nWhen a model provider is connected, this endpoint can be upgraded without changing the thread interface.',
  context_used:{thread_messages:messages.length,saved_memories_available:contextCount},
  claims:[
   {state:'observed',text:'A question was submitted in this authenticated thread.'},
   {state:'suspected',text:'The question may involve a decision or unresolved trade-off.'},
   {state:'recommended',text:'Separate what is known from what needs checking before acting.'}
  ]
 });
});
