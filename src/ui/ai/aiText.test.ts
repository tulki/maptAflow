import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { codeMatches, goalText, nodeCodes } from './aiText';
import { codeOf, marathons } from './test-utils';

/** The header for a goal with a counter, word for word as agreed. */
const HEADER_WITH_COUNTER = [
  'Это экспорт из maptA — дневника, где дни копятся вокруг целей.',
  '',
  'КАК ЧИТАТЬ',
  '• «Зачем» и «Дошёл, когда» — смысл цели и критерий, что она достигнута. Их не меняют.',
  '• «Счётчик: 3 из 10» — сколько засчитано готовыми результатами.',
  '• «Дерево» — пути к цели. Одна строка — один узел, вложенность — 2 пробела.',
  '  Формат строки: - Название #код · пометки',
  '  #код — постоянный номер узла.',
  '  Пометки: «результат» — засчитывается в счётчик, «+N» — вес; «готово 22 сен» / «не вышло 14 окт: причина» — узел закрыт. Без пометок — обычный пункт.',
  '  Результат — одно засчитываемое событие: конкретный турнир, забег, матч. Не делай пунктов вида «набрать 10 побед» — каждая победа станет своим результатом, когда случится.',
  '• «Дни» — когда человек занимался узлом и что запомнил. Это факты, не план.',
  '',
  'КАК ОТВЕЧАТЬ',
  '1. Сначала ответь на вопрос обычным текстом.',
  '2. Если предлагаешь новые пункты — в конце ответа дай ОДИН блок ```mapta с деревом целиком:',
  '   • существующие строки — без изменений, с #кодом;',
  '   • новые строки — без #кода, на своём месте во вложенности;',
  '   • каждая строка начинается с «- »; одна строка — один пункт: без переносов, жирного, нумерации и эмодзи.',
  '3. Пункт — конкретный шаг: с глагола, до 6 слов, чтобы было понятно, когда он сделан. Не повторяй существующие. Не глубже 3 уровней.',
  '4. В блок клади не больше 7 новых пунктов — ближайшие шаги. Если идей больше — перечисли их текстом вне блока.',
  '5. «· результат» ставь только тому, что действительно приближает счётчик.',
  '6. Не меняй и не удаляй существующие строки, не закрывай узлы, не придумывай дни — maptA примет только новые пункты.',
];

describe('«Для ИИ» export', () => {
  it('writes the header, the goal, the tree with codes and the days', () => {
    const t = marathons();
    const c = (id: string) => codeOf(t.w, t.goal, id);
    expect(goalText(t.w.snapshot, t.goal, '2026-11-30')).toBe(
      [
        ...HEADER_WITH_COUNTER,
        '',
        '# Пробежать 10 марафонов',
        'Зачем: доказать себе, что могу',
        'Дошёл, когда: финиширую 10 официальных марафонов',
        'Счётчик: 3 из 10',
        '',
        '## Дерево',
        '```mapta',
        `- Тренировки #${c(t.train)}`,
        `  - Длинные по субботам #${c(t.long)}`,
        `- Алматы 2026 #${c(t.almaty)} · результат +3 · готово 30 ноя`,
        `- Ташкент 2027 #${c(t.tashkent)} · результат`,
        `- Сочи 2026 #${c(t.sochi)} · результат · не вышло 30 ноя: травма`,
        '```',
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
    expect(text).not.toMatch(/счётчик|результат/i);
    expect(text).not.toMatch(/^Зачем:/m);
    expect(
      text
        .split('\n## Дерево')[0]!
        .split('\n')
        .filter((l) => /^\d\. /.test(l)),
    ).toHaveLength(5);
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
    expect(text).toContain('## Дерево\n```mapta\n```\n');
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
