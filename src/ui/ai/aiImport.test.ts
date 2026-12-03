import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import type { Id, MaptaEvent } from '../../core/model';
import { World } from '../../core/test-utils';
import { children } from '../../core/tree';
import { planImport, previewLines, replyLines, type ImportPlan } from './aiImport';
import { runUndo, undoSteps } from '../undo';
import { goalText } from './aiText';
import { codeOf, marathons } from './test-utils';

/** Add the plan with the same command as «+ Добавить пункт»; the new ids by key. */
function apply(w: World, plan: ImportPlan, events: MaptaEvent[] = []): Id[] {
  const ids: Id[] = [];
  for (const n of plan.add) {
    const parent = 'node' in n.parent ? n.parent.node : ids[n.parent.key]!;
    const result = w.run((c) => cmd.createNode(c, { parent, title: n.title, type: n.type }));
    events.push(...result.events);
    ids.push((result.events[0] as MaptaEvent).target);
  }
  return ids;
}

const titles = (w: World, parent: Id) => children(w.snapshot, parent).map((n) => n.title);

describe('round trip', () => {
  it('export → import adds nothing (with a counter)', () => {
    const t = marathons();
    const text = goalText(t.w.snapshot, t.goal, t.w.today);
    const plan = planImport(t.w.snapshot, t.goal, text);
    expect(plan).toEqual({ add: [], skipped: [] });
    expect(previewLines(t.w.snapshot, plan)).toEqual(['В ответе нет новых пунктов.']);
  });

  it('export → import adds nothing (no counter)', () => {
    const w = new World();
    const goal = w.goal('Найти работу', 1, 'оффер');
    const cv = w.add(goal, 'task', 'Резюме');
    w.add(cv, 'task', 'Английская версия');
    w.add(goal, 'leading', 'Оффер');
    expect(planImport(w.snapshot, goal, goalText(w.snapshot, goal, w.today)).add).toEqual([]);
  });
});

describe('answers as AIs write them', () => {
  it('adds new lines under the nearest line above with a smaller indent', () => {
    const t = marathons();
    const c = (id: Id) => codeOf(t.w, t.goal, id);
    const answer = [
      'Вот обновлённое дерево:',
      '',
      '```',
      '## Дерево',
      `- Тренировки #${c(t.train)}`,
      `  - Длинные по субботам #${c(t.long)}`,
      '  - Интервалы',
      '    - 6×800 м',
      '  - Темповые',
      '- Минск 2027 · результат · план',
      `- Ташкент 2027 #${c(t.tashkent)} · результат`,
      '```',
      '',
      'Удачи на старте!',
      '- это не пункт',
    ].join('\n');
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => [n.title, n.type])).toEqual([
      ['Интервалы', 'task'],
      ['6×800 м', 'task'],
      ['Темповые', 'task'],
      ['Минск 2027', 'leading'],
    ]);
    expect(previewLines(t.w.snapshot, plan)).toEqual([
      'Добавится 4:',
      'под «Тренировки» — Интервалы, Темповые',
      'под «Интервалы» — 6×800 м',
      'под «Пробежать 10 марафонов» — Минск 2027',
    ]);
    const ids = apply(t.w, plan);
    expect(titles(t.w, t.train)).toEqual(['Длинные по субботам', 'Интервалы', 'Темповые']);
    expect(titles(t.w, ids[0]!)).toEqual(['6×800 м']);
    expect(t.w.node(ids[3]!).weight).toBe(1);
  });

  it('reads «*», «•», numbers and tabs, with no heading', () => {
    const t = marathons();
    const answer = [
      `* Тренировки #${codeOf(t.w, t.goal, t.train)}`,
      '\t• Растяжка',
      '\t\t1. Утром',
      '\t\t2. Вечером',
      '* **Питание**',
    ].join('\n');
    const plan = planImport(t.w.snapshot, t.goal, answer);
    const ids = apply(t.w, plan);
    expect(titles(t.w, t.train)).toEqual(['Длинные по субботам', 'Растяжка']);
    expect(titles(t.w, ids[0]!)).toEqual(['Утром', 'Вечером']);
    expect(titles(t.w, t.goal)).toContain('Питание');
  });

  it('keeps the title of an anchor that the AI renamed', () => {
    const t = marathons();
    const answer = `- Бег и ОФП #${codeOf(t.w, t.goal, t.train)}\n  - Пресс`;
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => n.title)).toEqual(['Пресс']);
    apply(t.w, plan);
    expect(t.w.node(t.train).title).toBe('Тренировки');
  });

  it('takes an existing title without a code as that node, not a copy', () => {
    const t = marathons();
    const answer = '-   тренировки  \n  - длинные по субботам\n  - Пресс\n  - Пресс';
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add).toEqual([{ key: 0, parent: { node: t.train }, title: 'Пресс', type: 'task' }]);
  });

  it('does not stop at blank lines between the пункты of «## Дерево»', () => {
    const t = marathons();
    const answer = [
      '## Дерево',
      `- Тренировки #${codeOf(t.w, t.goal, t.train)}`,
      '',
      '  - Интервалы',
      '',
      '',
      '- Минск 2027',
      '',
      'Почему так:',
      '- это пояснение',
    ].join('\n');
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => [n.title, n.parent])).toEqual([
      ['Интервалы', { node: t.train }],
      ['Минск 2027', { node: t.goal }],
    ]);
  });

  it('skips a code that fits several nodes: it does not pick one', () => {
    const w = new World();
    const goal = w.goal('Цель', 10);
    const a = w.add(goal, 'task', 'А');
    const b = w.add(goal, 'task', 'Б');
    // The same log with ids that end alike: «…1ba1f3» and «…2ba1f3».
    const ids: Record<string, string> = {
      [a]: '019ae3f2-0000-7000-8000-0000001ba1f3',
      [b]: '019ae3f2-0000-7000-8000-0000002ba1f3',
    };
    w.adopt(JSON.parse(JSON.stringify(w.events).replace(/[0-9a-f-]{36}/g, (id) => ids[id] ?? id)));
    const plan = planImport(w.snapshot, goal, '- А #ba1f3\n  - Внутри\n- Новое');
    expect(plan.add.map((n) => n.title)).toEqual(['Новое']);
    expect(previewLines(w.snapshot, plan)).toContain(
      '2 строки пропущено: не нашлось, куда добавить.',
    );
    expect(planImport(w.snapshot, goal, '- А #1ba1f3\n  - Внутри').add).toEqual([
      { key: 0, parent: { node: ids[a] }, title: 'Внутри', type: 'task' },
    ]);
  });

  it('skips an unknown code with its children', () => {
    const t = marathons();
    const answer = '- Что-то #ffff9999\n  - Внутри\n    - Глубже\n- Новое';
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => n.title)).toEqual(['Новое']);
    expect(previewLines(t.w.snapshot, plan)).toEqual([
      'Добавится 1:',
      'под «Пробежать 10 марафонов» — Новое',
      '3 строки пропущено: не нашлось, куда добавить.',
    ]);
  });

  it('does not add into a closed result: that would reopen it', () => {
    const t = marathons();
    const answer = [
      `- Алматы 2026 #${codeOf(t.w, t.goal, t.almaty)} · результат · готово`,
      '  - Восстановление',
      '    - Массаж',
      `- Ташкент 2027 #${codeOf(t.w, t.goal, t.tashkent)}`,
      '  - Виза',
    ].join('\n');
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => n.title)).toEqual(['Виза']);
    expect(previewLines(t.w.snapshot, plan)).toContain(
      '2 строки пропущено: «Алматы 2026» уже закрыт, внутрь не добавляю.',
    );
    apply(t.w, plan);
    expect(t.w.node(t.almaty).status).toBe('done');
    expect(t.w.node(t.tashkent).status).toBe('active');
  });

  it('makes a пункт of «· результат» when the goal has no counter', () => {
    const w = new World();
    const goal = w.goal('Найти работу', 1, 'оффер');
    const plan = planImport(w.snapshot, goal, '- Собеседование · результат');
    expect(plan.add.map((n) => n.type)).toEqual(['task']);
  });

  it('makes a пункт of a result inside a result', () => {
    const t = marathons();
    const answer = `- Ташкент 2027 #${codeOf(t.w, t.goal, t.tashkent)}\n  - Полумарафон · результат`;
    expect(planImport(t.w.snapshot, t.goal, answer).add.map((n) => n.type)).toEqual(['task']);
  });
});

describe('an answer copied from a chat with the mouse: no markers, only indents', () => {
  const copied = readFileSync(new URL('./fixtures/copied-answer.md', import.meta.url), 'utf8');

  function check(answer: string) {
    const w = new World();
    const goal = w.goal('Заработать 1 млрд ₸', 1, '1 000 000 000 ₸ на счетах');
    const plan = planImport(w.snapshot, goal, answer);
    expect(plan.skipped).toEqual([]);
    expect(plan.add).toHaveLength(24);
    const ids = apply(w, plan);
    expect(titles(w, goal)).toEqual([
      'Этап 1. Фундамент и первые 10 млн ₸',
      'Этап 2. Масштабирование и выход на 100 млн ₸',
      'Этап 3. Рывок к 1 миллиарду тенге (100 млн → 1 млрд ₸)',
    ]);
    expect(titles(w, ids[0]!)).toEqual([
      'Выйти на высокий активный доход от 1.5 млн ₸ в месяц',
      'Выстроить систему накопления капитала',
      'Запустить первые тесты масштабируемых гипотез',
    ]);
    expect(titles(w, ids[1]!)).toHaveLength(2);
    expect(titles(w, ids[19]!)).toHaveLength(4);
    expect(planImport(w.snapshot, goal, goalText(w.snapshot, goal, w.today)).add).toEqual([]);
  }

  it('reads every line under «## Дерево» as a пункт, nested by indent', () => {
    check(copied);
  });

  it('stops at «Почему так:» and the paragraph after it', () => {
    check(
      `Вот дерево:\n\n${copied}\nПочему так:\nЭтапы идут по порядку капитала.\n  Сначала доход, потом система.\n`,
    );
  });

  it('takes the heading bold, with a colon, inside a code block', () => {
    const body = copied.split('\n').slice(1).join('\n');
    check(`**Дерево:**\n\n${body}`);
    check(`### Дерево\n\`\`\`\n${body}\n\`\`\`\nУдачи!`);
  });

  it('skips blank lines inside the section', () => {
    expect(replyLines('## Дерево\nА\n\n  Б\n## Дни').map((l) => l.title)).toEqual(['А', 'Б']);
  });

  it('takes only the ```mapta block: text and lists after it do not count', () => {
    const body = copied.split('\n').slice(1).join('\n');
    check(
      [
        'Вот что я предлагаю:',
        '- сначала доход',
        '- потом система',
        '',
        '## Дерево',
        '```mapta',
        body.replace(/^(\s*)/gm, '$1- '),
        '```',
        '',
        'Почему так',
        '- этапы идут по порядку капитала',
        '1. Сначала доход',
        '   Потом система',
      ].join('\n'),
    );
  });

  it('takes a tree in ``` without a label; the advice list before it does not count', () => {
    const body = copied.split('\n').slice(1).join('\n');
    check(
      [
        'Несколько советов:',
        '- начни с дохода',
        '- не распыляйся',
        '1. откладывай каждый месяц',
        '',
        '```',
        body.replace(/^(\s*)(?=\S)/gm, '$1- '),
        '```',
        '',
        'Удачи!',
      ].join('\n'),
    );
  });

  it('skips a code block without a tree: the one with the tree is taken', () => {
    const answer = '```\nnpm install\n```\n\n```\n- Новый\n```\n\n```bash\necho hi\n```';
    expect(replyLines(answer).map((l) => l.title)).toEqual(['Новый']);
  });

  it('takes the last ```mapta block: an echoed export comes first', () => {
    const w = new World();
    const goal = w.goal('Цель', 1);
    const answer = `${goalText(w.snapshot, goal, w.today)}\nОтвет:\n\`\`\`mapta\n- Новый\n\`\`\``;
    expect(planImport(w.snapshot, goal, answer).add.map((n) => n.title)).toEqual(['Новый']);
  });
});

describe('undo', () => {
  it('one «Отменить» takes back the whole import and nothing else', async () => {
    const t = marathons();
    const before = t.w.snapshot;
    const events: MaptaEvent[] = [];
    const plan = planImport(before, t.goal, '- Сила\n  - Присед\n  - Выпады');
    const ids = apply(t.w, plan, events);
    expect(events.every((e) => e.type === 'node.created')).toBe(true);
    const run = (f: Parameters<World['run']>[0]) => Promise.resolve(t.w.run(f));
    await runUndo(
      {
        removeEntry: (m, e) => run((c) => cmd.removeEntry(c, m, e)),
        removeMark: (m) => run((c) => cmd.removeMark(c, m)),
        restoreEntry: (m, e) => run((c) => cmd.restoreEntry(c, m, e)),
        restoreMark: (m) => run((c) => cmd.restoreMark(c, m)),
        reopen: (n) => run((c) => cmd.reopen(c, n)),
        remove: (n) => run((c) => cmd.remove(c, n)),
        move: (n, p) => run((c) => cmd.move(c, n, p)),
        setToward: (m, to) => run((c) => cmd.setToward(c, m, to)),
      },
      undoSteps(before, events),
    );
    expect(ids.every((id) => t.w.node(id).removed)).toBe(true);
    expect(goalText(t.w.snapshot, t.goal, t.w.today)).toBe(goalText(before, t.goal, t.w.today));
  });
});

describe('days marks', () => {
  it('ignores «· N дн., последний …» on anchors and on new lines', () => {
    const t = marathons();
    const c = (id: Id) => codeOf(t.w, t.goal, id);
    const answer = [
      '```mapta',
      `- Тренировки #${c(t.train)} · 3 дн., последний 30 ноя`,
      `  - Длинные по субботам · 1 дн., последний 29 ноя`,
      '  - Интервалы · 2 дн., последний 1 дек',
      '- Минск 2027 · результат · 1 дн., последний 1 дек',
      `- Ташкент 2027 #${c(t.tashkent)} · результат · засчитано 2, последний 29 ноя`,
      '  - Виза · засчитано 1',
      '```',
    ].join('\n');
    const plan = planImport(t.w.snapshot, t.goal, answer);
    expect(plan.add.map((n) => [n.title, n.type])).toEqual([
      ['Интервалы', 'task'],
      ['Минск 2027', 'leading'],
      ['Виза', 'task'],
    ]);
  });
});

describe('reply lines', () => {
  it('reads the code in any case and drops other marks after «·»', () => {
    expect(replyLines('  - Алматы #C9D0 · результат · готово')).toEqual([
      { indent: 2, code: 'c9d0', title: 'Алматы', result: true },
    ]);
    expect(replyLines('- Минск · результат +3').map((l) => l.result)).toEqual([true]);
  });

  it('reads only the list under «Дерево» when there is one', () => {
    const text = '• пункт — просто дело\n## Дерево\n- А\n\n  - Б\n## Дни\n- В';
    expect(replyLines(text).map((l) => l.title)).toEqual(['А', 'Б']);
    const comments = '## Дерево\n- А\n\nПочему так:\n- потому что';
    expect(replyLines(comments).map((l) => l.title)).toEqual(['А']);
  });
});
