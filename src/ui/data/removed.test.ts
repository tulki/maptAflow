import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { removedNodes } from './removed';

describe('«Удалённое»', () => {
  it('lists the nodes deleted by hand, newest first, with goal, date and days', () => {
    const w = new World();
    const goal = w.goal('Пробежать 10 марафонов', 10);
    const train = w.add(goal, 'task', 'Тренировки');
    const long = w.add(train, 'task', 'Длинные по субботам');
    const swim = w.add(goal, 'task', 'Плавание');
    w.run((c) => cmd.markDone(c, train, { date: '2026-11-27' }));
    w.run((c) => cmd.markDone(c, long, { date: '2026-11-28' }));
    w.run((c) => cmd.remove(c, swim));
    w.advance(60 * 24);
    w.run((c) => cmd.remove(c, train));
    expect(removedNodes(w.snapshot, w.events)).toEqual([
      {
        id: train,
        title: 'Тренировки',
        goal: 'Пробежать 10 марафонов',
        removedOn: '2026-12-01',
        days: 2,
      },
      {
        id: swim,
        title: 'Плавание',
        goal: 'Пробежать 10 марафонов',
        removedOn: '2026-11-30',
        days: 0,
      },
    ]);
    // «Вернуть» brings back what was under it too.
    w.run((c) => cmd.restore(c, train));
    expect(removedNodes(w.snapshot, w.events).map((r) => r.id)).toEqual([swim]);
  });
});
