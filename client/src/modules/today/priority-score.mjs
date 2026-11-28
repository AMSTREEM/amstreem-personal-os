export function clamp01(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
}

export function priorityScore({ deadlinePressure = 0, goalWeight = 0, neglect = 0, statedEnergy = 0.5 } = {}) {
  const deadline = clamp01(deadlinePressure);
  const goal = clamp01(goalWeight);
  const ignored = clamp01(neglect);
  const energy = clamp01(statedEnergy);
  return Number((deadline * 0.4 + goal * 0.25 + ignored * 0.2 + energy * 0.15).toFixed(6));
}

export function deadlinePressure(dueDate, today = new Date().toISOString().slice(0, 10)) {
  if (!dueDate) return 0;
  const due = Date.parse(`${dueDate}T12:00:00Z`);
  const current = Date.parse(`${today}T12:00:00Z`);
  if (!Number.isFinite(due) || !Number.isFinite(current)) return 0;
  const days = Math.round((due - current) / 86400000);
  if (days <= 0) return Math.min(1, 0.85 + Math.min(7, Math.abs(days)) * 0.02);
  if (days >= 14) return 0;
  return Number((0.85 * (1 - days / 14)).toFixed(6));
}
