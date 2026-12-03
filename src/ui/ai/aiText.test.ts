import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { codeMatches, goalText, nodeCodes } from './aiText';
import { codeOf, marathons } from './test-utils';

describe('«Для ИИ» export', () => {
  it('writes the header, the goal, the tree with codes and the days', () => {
    const t = marathons();
    const c = (id: string) => codeOf(t.w, t.goal, id);
    expect(goalText(t.w.snapshot, t.goal, '2026-11-30')).toBe(
      [
        'maptA — дневник цели. Как читать:',
        '• пункт — просто дело; результат — засчитывается в счётчик цели.',
        '• вложенность — отступом. #код — номер узла, не меняй его.',
        'Если предлагаешь новые пункты — верни раздел «Дерево» целиком в блоке кода (```),',
        'новые строки пиши без #кода. Остальное maptA не примет.',
        '',
        '# Пробежать 10 марафонов',
        'Зачем: доказать себе, что могу',
        'Дошёл, когда: финиширую 10 официальных марафонов',
        'Счётчик: 3 из 10',
        '',
        '## Дерево',
        `- Тренировки #${c(t.train)}`,
        `  - Длинные по субботам #${c(t.long)}`,
        `- Алматы 2026 #${c(t.almaty)} · результат +3 · готово 30 ноя`,
        `- Ташкент 2027 #${c(t.tashkent)} · результат`,
        `- Сочи 2026 #${c(t.sochi)} · результат · не вышло 30 ноя: травма`,
        '',
        '## Дни',
        '30 ноя — Тренировки: 12 км; тяжело после перерыва',
        '30 ноя — Алматы 2026',
        '29 ноя — Длинные по субботам: 25 км',
        '31 дек 2025 — Пробежать 10 марафонов: решил',
        '',
        'Мой вопрос:',
        '',
      ].join('\n'),
    );
  });

  it('has no counter and no «результат» for a goal without a counter', () => {
    const w = new World();
    const goal = w.goal('Найти работу', 1, 'оффер');
    const offer = w.add(goal, 'leading', 'Оффер');
    w.run((c) => cmd.close(c, offer, 'done'));
    const text = goalText(w.snapshot, goal);
    expect(text).not.toMatch(/Счётчик|результат|Зачем/);
    expect(text).toContain(`- Оффер #${codeOf(w, goal, offer)} · готово 30 ноя\n`);
    expect(text).toContain('## Дни\n30 ноя — Оффер\n');
  });

  it('says how a closed goal ended and keeps the days of deleted пункты', () => {
    const w = new World();
    const goal = w.goal('Выучить испанский', 1, 'B1');
    const app = w.add(goal, 'task', 'Приложение');
    w.run((c) => cmd.markDone(c, app, { note: 'урок 1\nурок 2' }));
    w.run((c) => cmd.remove(c, app));
    w.run((c) => cmd.close(c, goal, 'dropped', 'не до того'));
    const text = goalText(w.snapshot, goal);
    expect(text).toContain('Статус: отпущено 30 ноя: не до того');
    expect(text).toContain('## Дерево\n(пока пусто)\n');
    expect(text).toContain('30 ноя — Приложение (удалён): урок 1; урок 2');
  });
});

describe('#код', () => {
  it('is the last 4 hex digits, longer for both ids that share them', () => {
    const a = '019ae3f2-0000-7000-8000-00000000a1f3';
    const b = '019ae3f2-0000-7000-8000-0000001ba1f3';
    const c = '019ae3f2-0000-7000-8000-0000002ba1f3';
    const d = '019ae3f2-0000-7000-8000-00000000c9d0';
    const codes = nodeCodes([a, b, c, d]);
    expect(codes.get(a)).toBe('0a1f3');
    expect(codes.get(b)).toBe('1ba1f3');
    expect(codes.get(c)).toBe('2ba1f3');
    expect(codes.get(d)).toBe('c9d0');
    expect([b, c].filter((id) => codeMatches(id, 'BA1F3'))).toEqual([b, c]);
    expect(codeMatches(b, '1ba1f3')).toBe(true);
  });
});
