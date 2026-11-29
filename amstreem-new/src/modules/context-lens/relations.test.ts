import { describe, expect, it } from 'vitest';
import { getRelatedLensIds, type LensTargetDescriptor } from './relations';

describe('Context Lens lineage selection', () => {
  const targets: LensTargetDescriptor[] = [
    { id: 'goal-1', parentId: null },
    { id: 'project-1', parentId: 'goal-1' },
    { id: 'project-2', parentId: 'goal-1' },
    { id: 'task-1', parentId: 'project-1' },
    { id: 'orphan', parentId: 'missing' },
  ];

  it('returns the parent, children and siblings for a selected entity', () => {
    expect(getRelatedLensIds(targets, 'project-1').sort()).toEqual(['goal-1', 'project-2', 'task-1']);
  });

  it('does not invent links for orphan entities', () => {
    expect(getRelatedLensIds(targets, 'orphan')).toEqual([]);
  });

  it('handles a 1,500-entity view within the interaction budget', () => {
    const large = Array.from({ length: 1500 }, (_, index) => ({
      id: 'entity-' + index,
      parentId: index === 0 ? null : 'entity-0',
    }));
    const start = performance.now();
    const related = getRelatedLensIds(large, 'entity-0');
    expect(related).toHaveLength(1499);
    expect(performance.now() - start).toBeLessThan(100);
  });
});
