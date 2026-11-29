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


/** Return a new, highest-score-first list without mutating the source array. */
export function rankByPriority<T>(items: T[], score: (item: T) => number): T[] {
  return [...items].sort((a, b) => score(b) - score(a));
}
