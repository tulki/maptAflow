import { describe, expect, it } from 'vitest';
import * as cmd from '../core/commands';
import { World } from '../core/test-utils';
import { EXPORT_LABELS_RU, exportMarkdown, parseFrontMatter, writeFrontMatter } from './markdown';

describe('front matter', () => {
  it('round-trips flat fields of any kind', () => {
    const meta = {
      id: 'abc',
      title: 'Как: готовлюсь # к турниру',
      count: 3,
      flag: true,
      empty: '',
      nothing: null,
      numberLike: '42',
      quote: 'it\'s "fine"',
      ext: { 'x-app': { a: [1, 2] } },
    };
    const text = writeFrontMatter(meta, 'Body\n');
    const back = parseFrontMatter(text);
    expect(back.body).toBe('Body\n');
    expect(back.meta).toEqual(meta);
  });

  it('reads hand-written YAML scalars and files without front matter', () => {
    expect(
      parseFrontMatter("---\na: 'single ''quoted'''\nb: ~\nc: \"bad\nd: -1.5\n---\nx").meta,
    ).toEqual({
      a: "single 'quoted'",
      b: null,
      c: '"bad',
      d: -1.5,
    });
    expect(parseFrontMatter('just text')).toEqual({ meta: {}, body: 'just text' });
    expect(parseFrontMatter('---\r\nid: x\r\n---\r\nbody').meta).toEqual({ id: 'x' });
  });
});

function books() {
  const w = new World();
  const g = w.goal('Прочитать 100 книг', 100, '100 книг прочитаны до конца');
  w.run((c) => cmd.editGoal(c, g, { why: 'Своя библиотека' }));
  const classics = w.add(g, 'note', 'Классика');
  const war = w.add(classics, 'leading', 'Война и мир');
  const vol1 = w.add(war, 'task', 'Том 1');
  w.add(war, 'task', 'Том 2');
  const pages = w.add(g, 'repeat', '10 страниц в день');
  w.run((c) => cmd.setRepeat(c, pages, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'));
  w.run((c) => cmd.markDone(c, pages, { date: '2026-11-29' }));
  w.run((c) => cmd.markDone(c, pages));
  const morning = w.add(g, 'task', 'Читать по утрам');
  w.add(morning, 'task', 'Будильник на 6:00');
  w.run((c) => cmd.close(c, morning, 'dropped', 'Не высыпаюсь'));
  const due = w.add(g, 'task', 'Купить полку');
  w.run((c) => cmd.setDue(c, due, '2026-12-05'));
  w.run((c) => cmd.editNotes(c, due, 'икея\nили на заказ'));
  w.run((c) => cmd.close(c, vol1, 'done'));
  const hidden = w.add(g, 'task', 'Скрытая');
  w.run((c) => cmd.remove(c, hidden));
  return { w, g, war, pages };
}

describe('exportMarkdown (TZ §4.4)', () => {
  it('exports a whole goal for an AI', () => {
    const { w, g } = books();
    expect(exportMarkdown(w.snapshot, g, { today: '2026-11-30' })).toBe(
      [
        '# Цель: Прочитать 100 книг',
        '',
        '- Критерий: 100 книг прочитаны до конца',
        '- Зачем: Своя библиотека',
        '- Счётчик: 0 / 100',
        '- Выгружено: 2026-11-30',
        '',
        '(n1 — цель)',
        '',
        '## Ведущие ветки',
        '',
        '- n2 · Классика · папка',
        '  - n3 · Война и мир · ведущая, вес 1',
        '    - n4 · Том 1 · шаг, отметок: 1, последняя 2026-11-30 · сделано',
        '    - n5 · Том 2 · шаг',
        '',
        '## Остальные ветки',
        '',
        '- n6 · 10 страниц в день · повторяемое, пн, вт, ср, чт, пт, отметок: 2, последняя 2026-11-30',
        '- n9 · Купить полку · шаг, срок 2026-12-05',
        '  > икея или на заказ',
        '',
        '## Закрытые гипотезы и провалы',
        '',
        '- n7 · Читать по утрам · шаг · гипотеза закрыта: «Не высыпаюсь»',
        '',
        '## Как ответить',
        '',
        ...EXPORT_LABELS_RU.answerRules,
        '',
      ].join('\n'),
    );
  });

  it('exports a branch with breadcrumbs and short IDs starting at it', () => {
    const { w, war } = books();
    const text = exportMarkdown(w.snapshot, war, { today: '2026-11-30' });
    expect(text).toContain('## Ветка: n1 · Война и мир · ведущая, вес 1');
    expect(text).toContain('Путь: Прочитать 100 книг › Классика › Война и мир');
    expect(text).toContain('- n2 · Том 1 · шаг, отметок: 1, последняя 2026-11-30 · сделано');
    expect(text).toContain('## Ведущие ветки\n\n_пока пусто_');
  });

  it('shows a closed goal, a daily schedule and loose nodes', () => {
    const w = new World();
    const g = w.goal('Марафон', 1);
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.setRepeat(c, r, 'FREQ=DAILY'));
    const failed = w.add(g, 'task', 'Без причины в данных');
    w.run((c) => cmd.close(c, failed, 'failed', 'x'));
    w.run((c) => cmd.close(c, g, 'failed', 'травма'));
    const text = exportMarkdown(w.snapshot, g, { today: '2026-11-30' });
    expect(text).toContain('- не получилось\n');
    expect(text).toContain('Бег · повторяемое, каждый день');
    expect(() => exportMarkdown(w.snapshot, 'nope', { today: '2026-11-30' })).toThrow();
  });
});
