import { describe, expect, it } from 'vitest';
import * as cmd from '../core/commands';
import { markId } from '../core/ids';
import * as reduce from '../core/reduce';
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
  const g = w.goal('Прочитать 100 книг', 100, '100 книг дочитаны до конца');
  w.run((c) =>
    cmd.editGoal(c, g, { why: 'своя библиотека — и помнить, что из каждой книги вынес' }),
  );
  const war = w.add(g, 'leading', 'Война и мир');
  const vol1 = w.add(war, 'task', 'Том 1');
  const vol2 = w.add(war, 'task', 'Том 2');
  w.run((c) => cmd.close(c, vol1, 'done'));
  w.run((c) => cmd.setDue(c, vol2, '2026-12-10'));
  const pages = w.add(g, 'repeat', '10 страниц в день');
  w.run((c) => cmd.setRepeat(c, pages, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'));
  for (const date of ['2026-10-30', '2026-11-01', '2026-11-29', '2026-11-30']) {
    w.run((c) => cmd.markDone(c, pages, { date }));
  }
  for (const title of ['Сапиенс', 'Мастер и Маргарита']) {
    const book = w.add(g, 'leading', title);
    w.add(book, 'task', 'Глава 1');
    w.run((c) => cmd.close(c, book, 'done'));
  }
  const ulysses = w.add(g, 'leading', 'Улисс');
  w.run((c) => cmd.close(c, ulysses, 'failed', 'не моё сейчас, вернусь после Одиссеи'));
  const morning = w.add(g, 'task', 'Читать по утрам');
  w.add(morning, 'task', 'Будильник на 6:00');
  w.run((c) => cmd.close(c, morning, 'dropped', 'не высыпаюсь, перенёс на вечер'));
  const hidden = w.add(g, 'task', 'Скрытая');
  w.run((c) => cmd.remove(c, hidden));
  w.run((c) =>
    cmd.createDoc(c, war, {
      kind: 'guide',
      title: 'Как я читаю большие романы',
      body: 'Сначала карта героев.\n\nПотом по главе в день.',
    }),
  );
  w.run((c) => cmd.createDoc(c, g, { kind: 'reference', body: 'x'.repeat(600) }));
  const entry = w.snapshot.marks[markId(pages, '2026-11-30')]!.entries[0]!.id;
  w.run((c) =>
    cmd.attachPhoto(c, markId(pages, '2026-11-30'), entry, {
      media_type: 'image/jpeg',
      size: 1,
      sha256: 'a'.repeat(64),
      extension: 'jpg',
    }),
  );
  return { w, g, war, pages };
}

describe('exportMarkdown (TZ §4.4, sample of the concept)', () => {
  it('exports a whole goal for an AI', () => {
    const { w, g } = books();
    expect(exportMarkdown(w.snapshot, g, { today: '2026-11-30' }).markdown).toBe(
      [
        '# Цель: Прочитать 100 книг',
        'Критерий: 100 книг дочитаны до конца',
        'Прогресс: 2/100 · создана 2026-11-30',
        'Зачем: своя библиотека — и помнить, что из каждой книги вынес',
        '',
        EXPORT_LABELS_RU.legend,
        '',
        '## Дерево',
        '- [ ] [n2] Война и мир (вед. +1)',
        '  - [x] [n3] Том 1',
        '  - [ ] [n4] Том 2 — срок 2026-12-10',
        '- [ ] [n5] 10 страниц в день (повтор: пн–пт; отмечено 3 дня за последние 30)',
        '- [x] Сделано ведущих: 2 — Сапиенс, Мастер и Маргарита',
        '',
        '## Уже пробовали и не сработало',
        '- [!] [n6] Улисс — не получилось: «не моё сейчас, вернусь после Одиссеи»',
        '- [-] [n7] Читать по утрам — гипотеза закрыта: «не высыпаюсь, перенёс на вечер»',
        '',
        '## Документы',
        '- d1 (инструкция) к n2: «Как я читаю большие романы»',
        '  > Сначала карта героев.',
        '  >',
        '  > Потом по главе в день.',
        '- d2 (справка) к n1: «без названия»',
        '- Фото: 1 (не прикладываются)',
        '',
        '---',
        'Предлагай новые ветки строками вида:',
        '[new] под nX: название',
        'Не предлагай то, что уже есть в «Уже пробовали и не сработало».',
        '',
      ].join('\n'),
    );
  });

  it('returns the short ID table for every nX in the text', () => {
    const { w, g, war, pages } = books();
    const { markdown, ids } = exportMarkdown(w.snapshot, g, { today: '2026-11-30' });
    const titles = Object.fromEntries(
      Object.entries(ids).map(([short, id]) => [short, w.snapshot.byId[id]?.title]),
    );
    expect(titles).toEqual({
      n1: 'Прочитать 100 книг',
      n2: 'Война и мир',
      n3: 'Том 1',
      n4: 'Том 2',
      n5: '10 страниц в день',
      n6: 'Улисс',
      n7: 'Читать по утрам',
    });
    expect(ids.n2).toBe(war);
    expect(ids.n5).toBe(pages);
    const inText = new Set(markdown.match(/\bn\d+\b/g));
    expect(new Set(Object.keys(ids))).toEqual(inText);
    // A branch export numbers from the branch.
    expect(exportMarkdown(w.snapshot, war, { today: '2026-11-30' }).ids.n1).toBe(war);
  });

  it('exports a branch: breadcrumbs first, the branch is n1', () => {
    const { w, war } = books();
    const text = exportMarkdown(w.snapshot, war, { today: '2026-11-30' }).markdown;
    const lines = text.split('\n');
    expect(lines[0]).toBe('# Цель: Прочитать 100 книг → Война и мир');
    expect(text).toContain(
      '## Дерево\n- [ ] [n1] Война и мир (вед. +1)\n  - [x] [n2] Том 1\n  - [ ] [n3] Том 2 — срок 2026-12-10\n',
    );
    expect(text).toContain('- d1 (инструкция) к n1: «Как я читаю большие романы»');
    expect(text).not.toContain('## Уже пробовали');
    expect(text).not.toContain('Фото');
  });

  it('shows a closed goal, schedules and plural forms', () => {
    const w = new World();
    const g = w.goal('Марафон', 1);
    const daily = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.setRepeat(c, daily, 'FREQ=DAILY'));
    w.run((c) => cmd.markDone(c, daily));
    const some = w.add(g, 'repeat', 'Зал');
    w.run((c) => cmd.setRepeat(c, some, 'FREQ=WEEKLY;BYDAY=MO,WE,SA,SU'));
    w.add(g, 'repeat', 'Растяжка');
    w.run((c) => cmd.close(c, g, 'failed', 'травма'));
    const text = exportMarkdown(w.snapshot, g, { today: '2026-11-30' }).markdown;
    expect(text).toContain('Прогресс: 0/1 · создана 2026-11-30 · не получилось');
    expect(text).toContain('Бег (повтор: каждый день; отмечено 1 день за последние 30)');
    expect(text).toContain('Зал (повтор: пн, ср, сб, вс; отмечено 0 дней за последние 30)');
    expect(text).toContain('Растяжка (повтор; отмечено 0 дней за последние 30)');
    expect(() => exportMarkdown(w.snapshot, 'nope', { today: '2026-11-30' })).toThrow();
  });

  it('exports a loose node without goal lines', () => {
    const { snapshotFrom } = reduce;
    const s = snapshotFrom({
      nodes: [
        {
          id: 'x',
          parent: null,
          type: 'note',
          title: 'Мысли',
          status: 'active',
          order: 'a0',
          created_at: 'c',
          updated_at: 'u',
        },
        {
          id: 'l',
          parent: 'x',
          type: 'link',
          ref: 'gone',
          title: 'Ссылка',
          order: 'a0',
          created_at: 'c',
          updated_at: 'u',
        },
      ],
    });
    const text = exportMarkdown(s, 'x', { today: '2026-11-30' }).markdown;
    expect(text.split('\n')[0]).toBe('# Мысли');
    expect(text).toContain('- [ ] [n1] Мысли\n  - [ ] [n2] Ссылка (ссылка)');
  });
});
