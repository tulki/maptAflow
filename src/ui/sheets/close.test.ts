import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { closeOptions, firstOption, leadingLost, needsReason, openInside } from './close';

describe('closing sheet', () => {
  it('offers outcomes by type, with "Отпустить" for a goal', () => {
    const w = new World();
    const goal = w.goal('Книги', 3);
    const habit = w.add(goal, 'repeat', 'Читать');
    const step = w.add(goal, 'task', 'Шаг');
    expect(closeOptions(w.snapshot, step).map((o) => o.label)).toEqual([
      'Сделано',
      'Не получилось',
      'Передумал',
    ]);
    expect(closeOptions(w.snapshot, habit).map((o) => o.label)).toEqual(['Закрыть', 'Передумал']);
    expect(closeOptions(w.snapshot, goal).map((o) => o.label)).toEqual([
      'Сделано',
      'Не получилось',
      'Отпустить',
    ]);
    expect(closeOptions(w.snapshot, 'nope')).toEqual([]);
  });

  it('blocks goal "done" until the counter reaches the target', () => {
    const w = new World();
    const goal = w.goal('Книги', 2);
    const book = w.add(goal, 'leading', 'Книга');
    const options = closeOptions(w.snapshot, goal);
    expect(options[0]).toMatchObject({ status: 'done', disabled: true });
    expect(firstOption(options)).toBe('failed');
    w.run((c) => cmd.setWeight(c, book, 2));
    w.run((c) => cmd.close(c, book, 'done'));
    expect(closeOptions(w.snapshot, goal)[0]?.disabled).toBe(false);
  });

  it('asks why only for failed and dropped', () => {
    expect(needsReason('done')).toBe(false);
    expect(needsReason('failed')).toBe(true);
    expect(needsReason('dropped')).toBe(true);
  });

  it('lists what is open inside with the flag of closePreview', () => {
    const w = new World();
    const goal = w.goal();
    const folder = w.add(goal, 'note', 'Книги');
    const book = w.add(folder, 'task', 'Улисс');
    const chapters = w.add(book, 'task', 'Главы 1–3');
    const lead = w.add(book, 'leading', 'Прочитать');
    const inner = w.add(lead, 'task', 'Внутри');
    // Core's closePreview: lifting is offered everywhere except when closing the goal.
    expect(openInside(w.snapshot, book)).toEqual([
      { id: chapters, title: 'Главы 1–3', type: 'task', canKeep: true },
      { id: lead, title: 'Прочитать', type: 'leading', canKeep: true },
      { id: inner, title: 'Внутри', type: 'task', canKeep: true },
    ]);
    expect(openInside(w.snapshot, folder).every((o) => o.canKeep)).toBe(true);
    expect(openInside(w.snapshot, goal).every((o) => !o.canKeep)).toBe(true);
    expect(openInside(w.snapshot, 'nope')).toEqual([]);
    expect(leadingLost(w.snapshot, book, new Set())).toBe(1);
    expect(leadingLost(w.snapshot, book, new Set([lead]))).toBe(0);
  });
});
