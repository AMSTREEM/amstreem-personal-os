export type RhythmDay={key:string;planned:number;done:number;label:string};
export type RhythmPoint=RhythmDay&{amplitude:number};
export function buildRhythmAmplitude(days:RhythmDay[],initial=0.62):RhythmPoint[]{let amplitude=Math.max(0.12,Math.min(1,initial));return days.map(day=>{if(day.planned>0&&day.done>0)amplitude=Math.min(1,amplitude+0.035);else if(day.planned>0)amplitude=Math.max(0.12,amplitude-0.025);return {...day,amplitude};});}

export function hasSevenDaysOfHabitData(dates:string[],now=new Date()):boolean{const unique=[...new Set(dates)].sort();if(unique.length<7)return false;const first=new Date(unique[0]+'T12:00:00');const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());return Math.floor((today.getTime()-new Date(first.getFullYear(),first.getMonth(),first.getDate()).getTime())/86400000)>=7;}
