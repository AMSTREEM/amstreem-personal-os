export type LensTargetDescriptor = { id: string; parentId: string | null };

export function getRelatedLensIds(
  targets: LensTargetDescriptor[],
  selectedId: string,
): string[] {
  const selected = targets.find((target) => target.id === selectedId);
  if (!selected) return [];
  const parentId = selected.parentId;
  return targets
    .filter((target) => target.id !== selectedId && (
      target.id === parentId ||
      target.parentId === selectedId ||
      (parentId !== null && target.parentId === parentId)
    ))
    .map((target) => target.id);
}
