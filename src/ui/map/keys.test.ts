import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { layoutTree } from './layout';
import { spaceAction, step } from './keys';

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

  it('skips "Сделано · N" when going right', () => {
    const w = new World();
    const goal = w.goal();
    const done = w.add(goal, 'leading', 'Сделанный');
    w.run((c) => cmd.close(c, done, 'done'));
    const l = layoutTree(w.snapshot, goal);
    expect(step(l, goal, 'ArrowRight')).toBe(goal);
  });

  it('marks with Space: steps toggle, results and habits once a day', () => {
    const w = new World();
    const goal = w.goal();
    const t = w.add(goal, 'task', 'Шаг');
    const h = w.add(goal, 'repeat', 'Привычка');
    const f = w.add(goal, 'note', 'Папка');
    expect(spaceAction(w.snapshot, t, w.today)).toBe('close');
    w.run((c) => cmd.close(c, t, 'done'));
    expect(spaceAction(w.snapshot, t, w.today)).toBe('reopen');
    expect(spaceAction(w.snapshot, h, w.today)).toBe('mark');
    w.run((c) => cmd.markDone(c, h, {}));
    expect(spaceAction(w.snapshot, h, w.today)).toBe('none');
    expect(spaceAction(w.snapshot, f, w.today)).toBe('none');
    expect(spaceAction(w.snapshot, goal, w.today)).toBe('none');
    expect(spaceAction(w.snapshot, 'nope', w.today)).toBe('none');
  });
});
