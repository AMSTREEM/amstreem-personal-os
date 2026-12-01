import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
export type AtlasTask={id:number;title:string;detail?:string;done:number|boolean;priority:number;parent_task_id?:number|null;project_id?:number|null;project_title?:string|null;goal_id?:number|null;due_date?:string|null;focus_minutes?:number};
export type AtlasHabit={id:number;title:string;name?:string;kind?:string;habit_type?:string;type?:string;completed?:number|boolean;done?:number|boolean;is_bad?:number|boolean;streak?:number};
export type AtlasGoal={id:number;title:string;detail?:string;status:string;target_date?:string|null;progress_pct?:number;linked_tasks?:number;completed_tasks?:number;focus_minutes?:number};
export type AtlasProject={id:number;title:string;description?:string;goal_id?:number|null;status:string;progress_pct?:number;milestones?:{id:number;title:string;completed:number;target_date?:string|null}[]};
export const todayKey=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function useAtlasSettings(){return useQuery({queryKey:['settings'],queryFn:()=>api<Record<string,string>>('/settings')});}
export function useAtlasTasks(){return useQuery({queryKey:['tasks'],queryFn:()=>api<AtlasTask[]>('/tasks')});}
export function useAtlasHabits(){const date=todayKey();return useQuery({queryKey:['habits',date],queryFn:()=>api<AtlasHabit[]>('/habits?date='+date)});}
export function useAtlasGoals(){return useQuery({queryKey:['goals'],queryFn:()=>api<AtlasGoal[]>('/goals')});}
export function useAtlasProjects(){return useQuery({queryKey:['projects'],queryFn:()=>api<AtlasProject[]>('/projects')});}
