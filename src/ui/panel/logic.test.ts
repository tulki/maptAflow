import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { doneAction, stepWeight, typeOptions } from './logic';

describe('item panel', () => {
  it('offers the four types with reasons for the unavailable ones', () => {
    const w = new World();
    const goal = w.goal();
    const war = w.add(goal, 'leading', 'Война и мир');
    const tom = w.add(war, 'task', 'Том 1');
    const options = typeOptions(w.snapshot, war);
    expect(options.map((o) => [o.label, o.selected, o.reason === undefined])).toEqual([
      ['Шаг', false, true],
      ['Результат', true, true],
      ['Привычка', false, false],
      ['Папка', false, true],
    ]);
    expect(typeOptions(w.snapshot, tom).find((o) => o.type === 'leading')?.reason).toBeTruthy();
    expect(typeOptions(w.snapshot, goal)).toEqual([]);
  });

  it('steps the weight, never below 1', () => {
    expect(stepWeight(undefined, 1)).toBe(2);
    expect(stepWeight(1, -1)).toBe(1);
    expect(stepWeight(5, -1)).toBe(4);
  });

  it('closes at once or opens the sheet when something closes along', () => {
    const w = new World();
    const goal = w.goal('Книги', 2);
    const war = w.add(goal, 'leading', 'Война и мир');
    const habit = w.add(goal, 'repeat', 'Читать');
    expect(doneAction(w.snapshot, habit)).toEqual({ kind: 'close', label: 'Закрыть' });
    w.add(war, 'task', 'Том 1');
    expect(doneAction(w.snapshot, war)).toEqual({ kind: 'sheet', label: 'Сделано' });
    expect(doneAction(w.snapshot, goal)).toEqual({ kind: 'blocked', label: 'Сделано' });
    w.run((c) => cmd.setWeight(c, war, 2));
    w.run((c) => cmd.close(c, war, 'done'));
    expect(doneAction(w.snapshot, goal)).toEqual({ kind: 'sheet', label: 'Сделано' });
    w.run((c) => cmd.close(c, habit, 'dropped', 'нет'));
    expect(doneAction(w.snapshot, habit)).toEqual({ kind: 'reopen' });
    expect(doneAction(w.snapshot, 'nope')).toEqual({ kind: 'none' });
  });
});
