import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { goalBadge } from './badge';

describe('goalBadge', () => {
  it('writes nothing for an open binary goal', () => {
    const w = new World();
    const goal = w.goal('Найти работу', 1);
    expect(goalBadge(w.snapshot, goal)).toEqual({ kind: 'none', text: '' });
  });

  it('counts "3 из 5" for an open goal with a counter, bounded to the target', () => {
    const w = new World();
    const goal = w.goal('Забеги', 2);
    const a = w.add(goal, 'leading', 'A');
    expect(goalBadge(w.snapshot, goal)).toEqual({
      kind: 'counter',
      points: 0,
      target: 2,
      ratio: 0,
      text: '0 из 2',
    });
    w.run((c) => cmd.close(c, a, 'done'));
    expect(goalBadge(w.snapshot, goal)).toMatchObject({ points: 1, ratio: 0.5, text: '1 из 2' });
    expect(goalBadge(w.snapshot, goal, 5)).toMatchObject({ ratio: 1, text: '5 из 2' });
  });

  it('shows the status and the date of closing for a closed binary goal', () => {
    const w = new World();
    const goal = w.goal('Сдать B2', 1);
    w.run((c) => cmd.close(c, goal, 'done'));
    expect(goalBadge(w.snapshot, goal)).toEqual({
      kind: 'closed',
      status: 'done',
      date: '2026-11-30',
      text: 'Пройдено · 30 ноября',
    });
  });

  it('shows the status, not the counter, once a goal with a counter is closed', () => {
    const w = new World();
    const books = w.goal('12 книг', 12);
    w.run((c) => cmd.close(c, books, 'dropped', 'сейчас важнее работа'));
    expect(goalBadge(w.snapshot, books).text).toBe('Отпущена · 30 ноября');
    const run = w.goal('Марафон', 3);
    w.run((c) => cmd.close(c, run, 'failed', 'травма'));
    expect(goalBadge(w.snapshot, run).text).toBe('Не вышло · 30 ноября');
  });

  it('takes the date of the latest closing after a reopen', () => {
    const w = new World();
    const goal = w.goal();
    w.run((c) => cmd.close(c, goal, 'done'));
    w.run((c) => cmd.reopen(c, goal));
    expect(goalBadge(w.snapshot, goal)).toEqual({ kind: 'none', text: '' });
    w.now += 2 * 86_400_000;
    w.run((c) => cmd.close(c, goal, 'done'));
    expect(goalBadge(w.snapshot, goal).text).toBe('Пройдено · 2 декабря');
  });

  it('writes nothing for what is not a goal', () => {
    const w = new World();
    const goal = w.goal();
    const step = w.add(goal, 'task', 'Шаг');
    expect(goalBadge(w.snapshot, step)).toEqual({ kind: 'none', text: '' });
    expect(goalBadge(w.snapshot, 'nope')).toEqual({ kind: 'none', text: '' });
  });
});
