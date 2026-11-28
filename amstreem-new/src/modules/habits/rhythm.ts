export type RhythmDay={key:string;planned:number;done:number;label:string};
export type RhythmPoint=RhythmDay&{amplitude:number};
export function buildRhythmAmplitude(days:RhythmDay[],initial=0.62):RhythmPoint[]{let amplitude=Math.max(0.12,Math.min(1,initial));return days.map(day=>{if(day.planned>0&&day.done>0)amplitude=Math.min(1,amplitude+0.035);else if(day.planned>0)amplitude=Math.max(0.12,amplitude-0.025);return {...day,amplitude};});}
