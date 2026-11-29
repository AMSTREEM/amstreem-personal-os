import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Sparkles, Star } from 'lucide-react';
import { supabase } from '../lib/supabase';

const themes = ['aurum','ember','abyss','verdant','rose-dusk','parchment','porcelain','sage-paper','blush-linen','mist-lavender'];
const optionalModules = ['Intelligence','Habits','Insights','Planning','Memory Rewind'];
type StarClaim = { id: number; text: string; confirmed: boolean };

export default function Onboarding({ userId, onComplete }: { userId: string; onComplete: () => void }) {
  const [step,setStep]=useState(0), [theme,setTheme]=useState('aurum');
  const [modules,setModules]=useState<string[]>(['Intelligence','Planning','Memory Rewind']);
  const [direction,setDirection]=useState(''), [story,setStory]=useState(''), [rules,setRules]=useState('');
  const [reviewed,setReviewed]=useState<StarClaim[]>([]), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const extracted=useMemo(()=>story.split(/[.!?\n]+/).map(v=>v.trim()).filter(v=>v.length>8).slice(0,5),[story]);
  const toggle=(name:string)=>setModules(current=>current.includes(name)?current.filter(v=>v!==name):[...current,name]);
  const review=()=>{setReviewed(extracted.map((text,id)=>({id,text,confirmed:false})));setStep(2);};
  useEffect(()=>{
    let active=true;
    const restore=async()=>{
      if(!supabase)return;
      const db=supabase.schema('public');
      const {data:birth,error}=await db.from('entities').select('id,title,body')
        .eq('user_id',userId).eq('kind','goal')
        .filter('body->>created_from','eq','constellation_birth').maybeSingle();
      if(!active||error||!birth)return;
      const savedBody=birth.body as {theme?:string;optional_modules?:string[];never_do?:string[]};
      setDirection(birth.title||'');
      if(savedBody.theme&&themes.includes(savedBody.theme))setTheme(savedBody.theme);
      if(Array.isArray(savedBody.optional_modules))setModules(savedBody.optional_modules.filter(value=>optionalModules.includes(value)));
      if(Array.isArray(savedBody.never_do))setRules(savedBody.never_do.join('\n'));
      const {data:priorClaims}=await db.from('claims').select('text,state')
        .eq('user_id',userId).eq('entity_id',birth.id).is('deleted_at',null)
        .filter('source->>type','eq','user_onboarding');
      if(!active)return;
      if(priorClaims?.length){
        setReviewed(priorClaims.map((claim,id)=>({id,text:claim.text,confirmed:claim.state==='confirmed'})));
        setStep(2);
      }else setStep(1);
    };
    void restore();
    return()=>{active=false;};
  },[userId]);
  const finish=async()=>{
    if(!supabase||busy)return;
    if(!direction.trim()){setError('Add one direction before continuing.');setStep(1);return;}
    setBusy(true);setError('');
    try{
      const db=supabase.schema('public');
      const body={onboarding_version:1,theme,optional_modules:modules,never_do:rules.split(/\n+/).map(v=>v.trim()).filter(Boolean),created_from:'constellation_birth'};
      // Resume an earlier interrupted attempt instead of creating another goal.
      const {data:existingBirth,error:lookupError}=await db.from('entities').select('id')
        .eq('user_id',userId).eq('kind','goal').filter('body->>created_from','eq','constellation_birth').maybeSingle();
      if(lookupError)throw lookupError;
      let entityId=existingBirth?.id;
      if(entityId){
        const {error:entityError}=await db.from('entities').update({title:direction.trim().slice(0,180),body})
          .eq('id',entityId).eq('user_id',userId);
        if(entityError)throw entityError;
      }else{
        const {data:entity,error:entityError}=await db.from('entities').insert({
          user_id:userId,kind:'goal',title:direction.trim().slice(0,180),body
        }).select('id').single();
        if(entityError||!entity)throw entityError||new Error('Your direction could not be saved.');
        entityId=entity.id;
      }

      // Claims are always created as suspected. The database's authenticated
      // confirm_claim RPC is the only permitted path to the confirmed state.
      const claimDrafts=[
        ...reviewed.filter(v=>v.text.trim()).map(v=>({
          text:v.text.trim().slice(0,4000),shouldConfirm:v.confirmed,
          source:{type:'user_onboarding',method:'mock_extraction',user_reviewed:v.confirmed},
          confidence:v.confirmed?1:0.55
        })),
        ...rules.split(/\n+/).map(v=>v.trim()).filter(Boolean).map(text=>({
          text:('Rule: '+text).slice(0,4000),shouldConfirm:true,
          source:{type:'user_onboarding',method:'explicit_user_rule'},confidence:1
        }))
      ];
      for(const draft of claimDrafts){
        const {data:matches,error:claimLookupError}=await db.from('claims').select('id,state')
          .eq('user_id',userId).eq('entity_id',entityId).eq('text',draft.text)
          .is('deleted_at',null).limit(1);
        if(claimLookupError)throw claimLookupError;
        let claim=matches?.[0];
        if(!claim){
          const {data:created,error:claimError}=await db.from('claims').insert({
            user_id:userId,entity_id:entityId,text:draft.text,state:'suspected',
            source:draft.source,confidence:draft.confidence
          }).select('id,state').single();
          if(claimError||!created)throw claimError||new Error('A reviewed claim could not be saved.');
          claim=created;
        }
        if(draft.shouldConfirm&&claim.state!=='confirmed'){
          const {error:confirmationError}=await db.rpc('confirm_claim',{p_claim_id:claim.id});
          if(confirmationError)throw confirmationError;
        }
      }

      const {error:themeError}=await db.from('user_settings').upsert({
        user_id:userId,theme,optional_modules:modules,auto_approve_categories:[],
        energy_rhythm_ai_allowed:false,updated_at:new Date().toISOString()
      },{onConflict:'user_id'});
      if(themeError)throw themeError;
      localStorage.setItem('amstreem.modules.v1',JSON.stringify(modules));
      localStorage.setItem('amstreem.appearance.v1',JSON.stringify({theme,hue:0,ambient:35,density:'comfortable',motion:'full'}));
      document.documentElement.dataset.theme=theme;document.documentElement.dataset.density='comfortable';document.documentElement.dataset.motion='full';
      sessionStorage.setItem('amstreem.onboarding.just-completed','1');setStep(3);window.setTimeout(onComplete,1200);
    }catch(err){
      const message=err&&typeof err==='object'&&'message' in err?String((err as {message:unknown}).message):'Onboarding could not be saved.';
      setError(message);
    }finally{setBusy(false);}
  };
  return <main className="onboarding-screen"><section className="onboarding-panel">
    <div className="onboarding-brand"><span className="wordmark-symbol">a<span>.</span></span><span className="wordmark-name">amstreem</span></div>
    <div className="onboarding-progress"><span>CONSTELLATION BIRTH</span><span>{step+1} / 4</span><i style={{width:((step+1)/4*100)+'%'}}/></div>
    {step===0&&<><span className="kicker">FIRST, MAKE IT YOURS</span><h1>Choose the atmosphere<br/><em>you want to return to.</em></h1><p className="onboarding-lead">Your theme can change at any time. Choose one to preview your space.</p>
      <div className="onboarding-theme-grid">{themes.map(value=><button type="button" key={value} className={theme===value?'selected':''} onClick={()=>{setTheme(value);document.documentElement.dataset.theme=value;}}><i className={'theme-swatch theme-'+value}/><span>{value.replace(/-/g,' ')}</span>{theme===value&&<Check size={13}/>}</button>)}</div>
      <div className="onboarding-preview"><span className="kicker">LIVE PREVIEW</span><div><span className="onboarding-preview-orb">a.</span><div><strong>A life, in motion.</strong><small>Build the life you’re working towards.</small></div></div></div>
      <button className="begin-button" onClick={()=>setStep(1)}>Continue <ArrowRight size={15}/></button></>}
    {step===1&&<><span className="kicker">TELL IT WHAT MATTERS</span><h1>What should this space<br/><em>help you move towards?</em></h1><p className="onboarding-lead">Write naturally. This first pass uses mocked extraction; nothing is treated as fact until you review it.</p>
      <label className="onboarding-label">YOUR FIRST DIRECTION<input value={direction} maxLength={180} onChange={e=>setDirection(e.target.value)} placeholder="Something meaningful you want to work towards…"/></label>
      <label className="onboarding-label">A LITTLE ABOUT YOUR WORLD<textarea rows={5} value={story} onChange={e=>setStory(e.target.value)} placeholder="What matters to you? What are you working on? What would help Amstreem understand your priorities?"/></label>
      <div className="onboarding-label">OPTIONAL MODULES <small>Choose only what you want to see.</small></div><div className="onboarding-module-list">{optionalModules.map(name=><label key={name}><input type="checkbox" checked={modules.includes(name)} onChange={()=>toggle(name)}/><span>{name}</span></label>)}</div>
      <div className="onboarding-actions"><button className="outline-button" onClick={()=>setStep(0)}>Back</button><button className="begin-button" onClick={review}>Review what I heard <ArrowRight size={15}/></button></div></>}
    {step===2&&<><span className="kicker">YOUR WORDS, YOUR CONTROL</span><h1>What I think <em>I heard.</em></h1><p className="onboarding-lead">Edit anything that is off. Stars stay Suspected until you tap to confirm them.</p>
      <div className="onboarding-extract-list">{reviewed.length?reviewed.map(item=><article key={item.id} className={item.confirmed?'onboarding-extract confirmed':'onboarding-extract'}><Star size={15}/><textarea rows={2} value={item.text} onChange={e=>setReviewed(current=>current.map(v=>v.id===item.id?{...v,text:e.target.value}:v))}/><button type="button" onClick={()=>setReviewed(current=>current.map(v=>v.id===item.id?{...v,confirmed:!v.confirmed}:v))}>{item.confirmed?'Confirmed':'Suspected · tap to confirm'}</button></article>):<p>No claims extracted. Your direction can still be saved.</p>}</div>
      <label className="onboarding-label">WHAT SHOULD I NEVER DO? <small>Each line becomes a confirmed rule. Leave blank if you prefer.</small><textarea rows={4} value={rules} onChange={e=>setRules(e.target.value)} placeholder={'Never change my data without asking.\nNever assume what matters to me.'}/></label>
      <div className="onboarding-actions"><button className="outline-button" onClick={()=>setStep(1)}>Back</button><button className="begin-button" disabled={busy} onClick={()=>void finish()}>{busy?'Saving your space…':'Create my space'} <ArrowRight size={15}/></button></div></>}
    {step===3&&<div className="onboarding-finish"><div className="onboarding-finish-orb"><Sparkles size={25}/></div><span className="kicker">YOUR CONSTELLATION IS READY</span><h1>A space that starts<br/><em>with your direction.</em></h1><p>Your first direction and reviewed context are saved. Opening your Lattice…</p></div>}
    {error&&<p className="onboarding-error" role="alert">{error}</p>}<p className="onboarding-foot">No gender questions. No assumptions. You decide what becomes part of your world.</p>
  </section></main>;
}
