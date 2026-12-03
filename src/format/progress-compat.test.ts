import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Id, Snapshot } from '../core/model';
import { progress } from '../core/progress';
import { children } from '../core/tree';
import { loadFolder } from './fixtures.test';
import { readFolder } from './mapta';

/** The counter as it was before results counted their marks: done results × weight. */
function oldProgress(snapshot: Snapshot, goalId: Id): number {
  let sum = 0;
  const visit = (id: Id) => {
    for (const child of children(snapshot, id)) {
      if (child.removed) continue;
      if (child.type === 'leading') {
        if (child.status === 'done') sum += child.weight ?? 1;
      } else visit(child.id);
    }
  };
  visit(goalId);
  return sum;
}

describe('older files count as before', () => {
  it.each(['full', 'spec-example'])('fixture %s: same numbers as the old rule', (name) => {
    const { snapshot } = readFolder(loadFolder(join(__dirname, 'fixtures/valid', name)));
    const goals = Object.values(snapshot.byId).filter((n) => n.type === 'goal');
    expect(goals.length).toBeGreaterThan(0);
    for (const goal of goals) {
      expect(progress(snapshot, goal.id)).toBe(oldProgress(snapshot, goal.id));
    }
  });
});
