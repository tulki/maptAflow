import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId } from './ids';
import { isScheduled, nextStep, parseRepeat, todoFor, weeklyRule } from './todo';
import { World } from './test-utils';

describe('schedule (SPEC 6.5)', () => {
  it('parses the supported RRULE subset', () => {
    expect(parseRepeat('FREQ=DAILY')).toEqual({ freq: 'DAILY' });
    expect(parseRepeat('FREQ=WEEKLY;BYDAY=MO,WE,FR')).toEqual({
      freq: 'WEEKLY',
      days: ['MO', 'WE', 'FR'],
    });
    expect(parseRepeat('FREQ=WEEKLY;BYDAY=MO,XX')).toBeNull();
    expect(parseRepeat('FREQ=WEEKLY;BYDAY=MO,MO')).toBeNull();
    expect(parseRepeat('FREQ=MONTHLY')).toBeNull();
    expect(weeklyRule(['FR', 'MO'])).toBe('FREQ=WEEKLY;BYDAY=MO,FR');
  });

  it('falls on the right days', () => {
    expect(isScheduled('FREQ=DAILY', '2026-12-06')).toBe(true);
    expect(isScheduled('FREQ=WEEKLY;BYDAY=MO', '2026-11-30')).toBe(true);
    expect(isScheduled('FREQ=WEEKLY;BYDAY=MO', '2026-12-01')).toBe(false);
    expect(isScheduled(undefined, '2026-11-30')).toBe(false);
    expect(isScheduled('garbage', '2026-11-30')).toBe(false);
  });
});

describe('todoFor', () => {
  it('groups by goal in order and keeps ticked items', () => {
    const w = new World();
    const books = w.goal('Книги');
    const sport = w.goal('Спорт');
    const run = w.add(sport, 'repeat', 'Бег');
    const pages = w.add(books, 'repeat', '10 страниц');
    const task = w.add(books, 'task', 'Купить книгу');
    w.add(books, 'repeat', 'Без расписания');
    w.run((c) => cmd.setRepeat(c, run, 'FREQ=DAILY'));
    w.run((c) => cmd.setRepeat(c, pages, 'FREQ=WEEKLY;BYDAY=MO'));
    w.run((c) => cmd.setDue(c, task, w.today));
    w.run((c) => cmd.markDone(c, task, { fromTodo: true }));

    const groups = todoFor(w.snapshot, w.today);
    expect(groups.map((g) => g.goal)).toEqual([books, sport]);
    expect(groups[0]?.items.map((i) => [i.node, i.reasons])).toEqual([
      [pages, ['repeat']],
      [task, ['planned', 'due']],
    ]);
    expect(groups[0]?.items[1]).toMatchObject({ mark: markId(task, w.today), entries: [{}] });
    expect(groups[0]?.items[1]).not.toHaveProperty('overdue');
    expect(todoFor(w.snapshot, '2026-12-01').map((g) => g.goal)).toEqual([sport]);
  });

  it('leaves out closed goals, hidden branches and loose nodes', () => {
    const w = new World();
    const g = w.goal();
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.setRepeat(c, r, 'FREQ=DAILY'));
    w.run((c) => cmd.remove(c, r));
    expect(todoFor(w.snapshot, w.today)).toEqual([]);
    w.run((c) => cmd.restore(c, r));
    w.run((c) => cmd.close(c, g, 'dropped', 'не сейчас'));
    expect(todoFor(w.snapshot, w.today)).toEqual([]);
  });
});

describe('nextStep (TZ §5)', () => {
  it('is the first open leaf that is not a note, preferring what is planned today', () => {
    const w = new World();
    const g = w.goal();
    expect(nextStep(w.snapshot, g, w.today)).toBeNull();
    const folder = w.add(g, 'note', 'Папка');
    expect(nextStep(w.snapshot, g, w.today)).toBeNull();
    const l = w.add(folder, 'leading', 'Ведущая');
    const a = w.add(l, 'task', 'A');
    const b = w.add(l, 'task', 'B');
    expect(nextStep(w.snapshot, g, w.today)).toBe(a);
    w.run((c) => cmd.planToday(c, b));
    expect(nextStep(w.snapshot, g, w.today)).toBe(b);
    w.run((c) => cmd.close(c, a, 'done'));
    w.run((c) => cmd.close(c, b, 'done'));
    expect(nextStep(w.snapshot, g, w.today)).toBe(l);
    w.run((c) => cmd.close(c, g, 'failed', 'стоп'));
    expect(nextStep(w.snapshot, g, w.today)).toBeNull();
  });
});
