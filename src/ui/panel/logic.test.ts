import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { closeActions, kindOptions, stepWeight } from './logic';

describe('panel', () => {
  it('offers «Пункт / Результат» with reasons for the unavailable one', () => {
    const w = new World();
    const goal = w.goal();
    const war = w.add(goal, 'leading', 'Война и мир');
    const tom = w.add(war, 'task', 'Том 1');
    const habit = w.add(goal, 'repeat', 'Бег');
    expect(kindOptions(w.snapshot, war).map((o) => [o.label, o.selected, o.reason])).toEqual([
      ['Пункт', false, undefined],
      ['Результат', true, undefined],
    ]);
    expect(kindOptions(w.snapshot, tom).find((o) => o.kind === 'result')?.reason).toBeTruthy();
    // An old habit is a пункт.
    expect(kindOptions(w.snapshot, habit).map((o) => o.selected)).toEqual([true, false]);
    expect(kindOptions(w.snapshot, goal)).toEqual([]);
  });

  it('keeps the weight at 1 or more', () => {
    expect(stepWeight(undefined, -1)).toBe(1);
    expect(stepWeight(2, 1)).toBe(3);
  });

  it('closes results and goals, never a пункт', () => {
    const w = new World();
    const goal = w.goal('Цель', 2);
    const result = w.add(goal, 'leading', 'Турнир');
    const item = w.add(goal, 'task', 'Тренировка');
    expect(closeActions(w.snapshot, item)).toEqual({ kind: 'none' });
    expect(closeActions(w.snapshot, result)).toEqual({ kind: 'result' });
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: true });
    w.run((c) => cmd.setWeight(c, result, 2));
    w.run((c) => cmd.close(c, result, 'done'));
    expect(closeActions(w.snapshot, result)).toEqual({ kind: 'reopen' });
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: false });
    // Old closed steps stay neutral.
    w.run((c) => cmd.close(c, item, 'done'));
    expect(closeActions(w.snapshot, item)).toEqual({ kind: 'none' });
  });

  it('lets a goal without results pass at any time', () => {
    const w = new World();
    const goal = w.goal();
    w.add(goal, 'task', 'Подать документы');
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: false });
  });
});
