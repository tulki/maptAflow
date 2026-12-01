import { describe, expect, it } from 'vitest';
import { World } from '../../core/test-utils';
import { added, indent, outdent } from './inlineAdd';

describe('inline add keys', () => {
  it('Tab nests under the previous step, Shift+Tab lifts back', () => {
    const w = new World();
    const goal = w.goal();
    const a = w.add(goal, 'task', 'A');
    const b = w.add(goal, 'task', 'B');
    // No step added yet: Tab nests under the last child.
    expect(indent(w.snapshot, { parent: goal })).toEqual({ parent: b });
    // After adding A: Tab nests under A.
    expect(indent(w.snapshot, added({ parent: goal }, a))).toEqual({ parent: a });
    expect(outdent(w.snapshot, goal, { parent: a })).toEqual({ parent: goal, prev: a });
    expect(outdent(w.snapshot, goal, { parent: goal })).toBeNull();
    expect(outdent(w.snapshot, goal, { parent: 'nope' })).toBeNull();
  });

  it('does not nest into a habit or an empty parent', () => {
    const w = new World();
    const goal = w.goal();
    expect(indent(w.snapshot, { parent: goal })).toBeNull();
    const habit = w.add(goal, 'repeat', 'Привычка');
    expect(indent(w.snapshot, { parent: goal })).toBeNull();
    expect(indent(w.snapshot, { parent: goal, prev: habit })).toBeNull();
  });
});
