import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { goalText } from './aiText';

describe('«Для ИИ» text', () => {
  it('writes the tree and every mark by date', () => {
    const w = new World();
    const goal = w.goal('Прочитать 100 книг', 100);
    w.run((c) => cmd.editGoal(c, goal, { why: 'своя библиотека' }));
    const war = w.add(goal, 'leading', 'Война и мир');
    const tom = w.add(war, 'task', 'Том 1');
    const old = w.add(goal, 'task', 'Читать по утрам');
    w.run((c) => cmd.markDone(c, tom, { note: '40 страниц' }));
    w.run((c) => cmd.markDone(c, goal, {}));
    w.run((c) => cmd.markDone(c, old, { date: '2026-11-29', note: 'не выспался' }));
    w.run((c) => cmd.remove(c, old));
    w.run((c) => cmd.close(c, war, 'failed', 'не моё'));
    expect(goalText(w.snapshot, goal, w.events)).toBe(
      [
        'Цель: Прочитать 100 книг',
        'Критерий: Понятно, когда дошёл',
        'Счётчик: 0 из 100',
        'Зачем: своя библиотека',
        '',
        'Дерево:',
        '- Война и мир (результат, +1 к цели, не вышло: «не моё»)',
        '  - Том 1',
        '',
        'Отметки по датам:',
        '2026-11-30',
        '- Том 1 · 12:00 · 40 страниц',
        '- Цель · 12:00',
        '- Война и мир · 12:00 · Не вышло: не моё',
        '2026-11-29',
        '- Читать по утрам (удалён) · 12:00 · не выспался',
        '',
      ].join('\n'),
    );
  });

  it('has no numbers for a goal without a counter', () => {
    const w = new World();
    const goal = w.goal('Найти работу', 1);
    w.add(goal, 'leading', 'Оффер');
    const text = goalText(w.snapshot, goal);
    expect(text).not.toMatch(/Счётчик|\+1/);
    expect(text).toContain('- Оффер (результат)');
    expect(text).toContain('Отметки по датам:\n(пусто)');
  });
});
