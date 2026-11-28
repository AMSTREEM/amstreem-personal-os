export type PriorityInputs = {
  deadlinePressure?: number;
  goalWeight?: number;
  neglect?: number;
  statedEnergy?: number;
};
export function clamp01(value: number): number;
export function priorityScore(input?: PriorityInputs): number;
export function deadlinePressure(dueDate: string | null | undefined, today?: string): number;
