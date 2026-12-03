import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { emptySnapshot } from '../../core/reduce';
import { World } from '../../core/test-utils';
import { strings } from '../strings';
import { wipeSummary } from './wipeSummary';

describe('wipeSummary', () => {
  it('counts goals not deleted and distinct days with marks', () => {
    const w = new World();
    const run = w.goal('Бег');
    const read = w.goal('Книги');
    const gone = w.goal('Удалённая');
    const a = w.add(run, 'repeat', 'Пробежка');
    const b = w.add(read, 'repeat', 'Чтение');
    w.run((c) => cmd.markDone(c, a, { date: '2026-11-27' }));
    w.run((c) => cmd.markDone(c, b, { date: '2026-11-27' }));
    w.run((c) => cmd.markDone(c, b, { date: '2026-11-28' }));
    w.run((c) => cmd.remove(c, gone));
    expect(wipeSummary(w.snapshot)).toEqual({ goals: 2, days: 2 });
  });

  it('is zero for an empty workspace', () => {
    expect(wipeSummary(emptySnapshot())).toEqual({ goals: 0, days: 0 });
  });

  it('reads on the data screen as goals and days, never as events', () => {
    expect(strings.data.summary(3, 12)).toBe('Здесь 3 цели и 12 дней с отметками.');
    expect(strings.data.summary(1, 1)).toBe('Здесь 1 цель и 1 день с отметками.');
    expect(strings.data.summary(0, 0)).toBe('Здесь пока пусто.');
  });
});
