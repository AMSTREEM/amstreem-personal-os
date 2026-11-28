export type RowChange<T> = {id:string|number;before:T|null;after:T|null};
export function applyRowChange<T extends {id:string|number}>(rows:T[],change:RowChange<T>):T[];
export function undoRowChange<T extends {id:string|number}>(rows:T[],change:RowChange<T>):T[];
