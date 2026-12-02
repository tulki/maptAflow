import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { layoutTree } from './layout';
import { step } from './keys';

describe('map keys', () => {
  it('walks the tree with arrows', () => {
    const w = new World();
    const goal = w.goal();
    const a = w.add(goal, 'task', 'A');
    const a1 = w.add(a, 'task', 'A1');
    const b = w.add(goal, 'task', 'B');
    const b1 = w.add(b, 'task', 'B1');
    const l = layoutTree(w.snapshot, goal);
    expect(step(l, goal, 'ArrowRight')).toBe(a);
    expect(step(l, a, 'ArrowRight')).toBe(a1);
    expect(step(l, a1, 'ArrowLeft')).toBe(a);
    expect(step(l, a, 'ArrowDown')).toBe(b);
    expect(step(l, b, 'ArrowUp')).toBe(a);
    // Cousins in the same column.
    expect(step(l, a1, 'ArrowDown')).toBe(b1);
    expect(step(l, goal, 'ArrowLeft')).toBe(goal);
    expect(step(l, b1, 'ArrowRight')).toBe(b1);
    expect(step(l, 'nope', 'ArrowUp')).toBe('nope');
  });

  it('goes right onto a done result too: nothing is folded', () => {
    const w = new World();
    const goal = w.goal();
    const done = w.add(goal, 'leading', 'Сделанный');
    w.run((c) => cmd.close(c, done, 'done'));
    const l = layoutTree(w.snapshot, goal);
    expect(step(l, goal, 'ArrowRight')).toBe(done);
  });
});
