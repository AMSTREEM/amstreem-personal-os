export type CapacityDay = { key: string };

export function isOverCapacity(taskMinutes: number, fixedMinutes: number, incomingMinutes: number, capacityHours: number): boolean {
  return taskMinutes + fixedMinutes + incomingMinutes > capacityHours * 60;
}

export function findNextAvailableDate(
  days: CapacityDay[],
  currentDay: string,
  taskMinutesByDay: Record<string, number>,
  fixedMinutesByDay: Record<string, number>,
  incomingMinutes: number,
  capacityHours: number,
): string | null {
  const currentIndex = days.findIndex((day) => day.key === currentDay);
  const ordered = [
    ...days.slice(Math.max(0, currentIndex + 1)),
    ...days.slice(0, Math.max(0, currentIndex)),
  ];
  return ordered.find((day) =>
    (taskMinutesByDay[day.key] ?? 0) +
    (fixedMinutesByDay[day.key] ?? 0) +
    incomingMinutes <= capacityHours * 60
  )?.key ?? null;
}
