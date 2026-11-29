export type PriorityInput={dueDate:string|null;priority:'low'|'normal'|'high';goalWeight?:number;neglectDays?:number;energyFit?:number;now?:Date};
export function priorityScore(input:PriorityInput):number{
 const now=input.now??new Date();
 const days=input.dueDate?Math.floor((new Date(input.dueDate+'T12:00:00').getTime()-new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime())/86400000):14;
 const deadline=input.dueDate?Math.max(0,Math.min(30,days<0?30:days===0?26:days<=2?20:days<=7?12:days<=14?6:0)):0;
 const priority=input.priority==='high'?18:input.priority==='normal'?10:3;
 const goal=Math.max(0,Math.min(1,input.goalWeight??0.5))*22;
 const neglect=Math.max(0,Math.min(30,input.neglectDays??0))/30*18;
 const energy=Math.max(0,Math.min(1,input.energyFit??0.5))*12;
 return Math.round(Math.min(100,deadline+priority+goal+neglect+energy)*100)/100;
}

export type RankableTodayItem = {
 id:string;
 due_date:string|null;
 priority:'low'|'normal'|'high';
 parent_id:string|null;
 created_at:string;
};
export function rankTodayItems<T extends RankableTodayItem>(items:T[],now:Date=new Date()):T[]{
 const score=(item:T)=>priorityScore({
  dueDate:item.due_date,
  priority:item.priority,
  goalWeight:item.parent_id?1:.45,
  neglectDays:Math.max(0,Math.floor((now.getTime()-new Date(item.created_at).getTime())/86400000)),
  now,
 });
 return [...items].sort((a,b)=>score(b)-score(a));
}
