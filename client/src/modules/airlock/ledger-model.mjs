const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
};
const equal = (a,b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

export function applyRowChange(rows, change) {
  const index = rows.findIndex(row => String(row.id) === String(change.id));
  const current = index < 0 ? null : rows[index];
  if (!equal(current, change.before ?? null)) throw new Error('The item changed after the proposal was created.');
  if (change.after == null) return rows.filter((_,i) => i !== index);
  if (index < 0) return [...rows, change.after];
  return rows.map((row,i) => i === index ? change.after : row);
}

export function undoRowChange(rows, change) {
  const index = rows.findIndex(row => String(row.id) === String(change.id));
  const current = index < 0 ? null : rows[index];
  if (!equal(current, change.after ?? null)) throw new Error('The item changed after approval; refusing to overwrite newer work.');
  if (change.before == null) return rows.filter((_,i) => i !== index);
  if (index < 0) return [...rows, change.before];
  return rows.map((row,i) => i === index ? change.before : row);
}
