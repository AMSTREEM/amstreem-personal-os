export const DAY_START = 8 * 60;
export const DAY_END = 20 * 60;
export const SLOT_MINUTES = 15;

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const overlaps = (startA, minutesA, startB, minutesB) =>
  startA < startB + minutesB && startB < startA + minutesA;

export function minuteOf(stamp) {
  const date = new Date(stamp);
  return date.getHours() * 60 + date.getMinutes();
}

export function toLocalStamp(date, minute) {
  return date + 'T' + String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}

export function buildCapacityProfile({ capacityMinutes, commitments, dayStart = DAY_START, dayEnd = DAY_END, step = SLOT_MINUTES }) {
  const base = clamp((capacityMinutes / (dayEnd - dayStart)) * 100, 12, 100);
  const slots = [];
  for (let minute = dayStart; minute < dayEnd; minute += step) {
    const blocked = commitments.some(item => overlaps(
      minute, step, minuteOf(item.start), Math.max(step, item.minutes || 60)
    ));
    slots.push({ minute, width: blocked ? Math.max(8, base * 0.16) : base, blocked });
  }
  return slots;
}

export function findPlanConflicts(items, start, minutes, excludeId = null) {
  return items.filter(item => item.id !== excludeId && overlaps(
    start, minutes, minuteOf(item.start), Math.max(SLOT_MINUTES, item.minutes || 60)
  ));
}

export function isOverCapacity(items, capacityMinutes, extraMinutes = 0, excludeId = null) {
  const planned = items.reduce((sum, item) => item.id === excludeId ? sum : sum + Math.max(SLOT_MINUTES, item.minutes || 60), 0);
  return planned + extraMinutes > capacityMinutes;
}

export function slotForCoordinate(clientX, rect, dayStart = DAY_START, dayEnd = DAY_END, step = SLOT_MINUTES) {
  const fraction = clamp((clientX - rect.left) / rect.width, 0, 1);
  return clamp(Math.round((dayStart + fraction * (dayEnd - dayStart)) / step) * step, dayStart, dayEnd - step);
}
