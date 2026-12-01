import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import {
  branchDays,
  canHoldSteps,
  daysThisWeek,
  flattenTree,
  isDimmed,
  rowIcon,
  rowMeta,
  scheduleShort,
} from './tree';

function books() {
  const w = new World();
  const goal = w.goal('Прочитать 100 книг', 100);
  const war = w.add(goal, 'leading', 'Война и мир');
  const tom1 = w.add(war, 'task', 'Том 1');
  const tom2 = w.add(war, 'task', 'Том 2');
  const ch = w.add(tom2, 'task', 'Главы 6–10');
  const pages = w.add(goal, 'repeat', '10 страниц в день');
  const ulysses = w.add(goal, 'task', 'Улисс');
  const morning = w.add(goal, 'repeat', 'Читать по утрам');
  const anna = w.add(goal, 'leading', 'Анна Каренина');
  const odyssey = w.add(goal, 'leading', 'Одиссея');
  const hidden = w.add(goal, 'task', 'Скрытое');
  w.run((c) => cmd.close(c, tom1, 'done'));
  w.run((c) => cmd.close(c, ulysses, 'failed', 'не моё сейчас'));
  w.run((c) => cmd.close(c, morning, 'dropped', 'не высыпаюсь'));
  w.run((c) => cmd.close(c, anna, 'done'));
  w.run((c) => cmd.close(c, odyssey, 'done'));
  w.run((c) => cmd.remove(c, hidden));
  return { w, goal, war, tom1, tom2, ch, pages, ulysses, morning, anna, odyssey };
}

describe('flattenTree', () => {
  it('lists the tree with depth, folds done results, skips hidden ones', () => {
    const t = books();
    expect(flattenTree(t.w.snapshot, t.goal)).toEqual([
      { kind: 'node', id: t.war, depth: 0 },
      { kind: 'node', id: t.tom1, depth: 1 },
      { kind: 'node', id: t.tom2, depth: 1 },
      { kind: 'node', id: t.ch, depth: 2 },
      { kind: 'node', id: t.pages, depth: 0 },
      { kind: 'node', id: t.ulysses, depth: 0 },
      { kind: 'node', id: t.morning, depth: 0 },
      { kind: 'done', parent: t.goal, depth: 0, ids: [t.anna, t.odyssey], open: false },
    ]);
  });

  it('unfolds "Сделано · N", adds rows and the inline input', () => {
    const t = books();
    const rows = flattenTree(t.w.snapshot, t.goal, {
      unfolded: new Set([t.goal]),
      addUnder: new Set([t.goal, t.war]),
      inputUnder: t.tom2,
    });
    expect(rows.filter((r) => r.kind !== 'node')).toEqual([
      { kind: 'input', parent: t.tom2, depth: 2 },
      { kind: 'add', parent: t.war, depth: 1 },
      { kind: 'done', parent: t.goal, depth: 0, ids: [t.anna, t.odyssey], open: true },
      { kind: 'add', parent: t.goal, depth: 0 },
    ]);
    expect(rows.some((r) => r.kind === 'node' && r.id === t.anna)).toBe(true);
  });
});

describe('row look', () => {
  it('picks the icon by type and state', () => {
    const t = books();
    const s = t.w.snapshot;
    expect(rowIcon(s, t.war)).toBe('leading');
    expect(rowIcon(s, t.tom1)).toBe('done');
    expect(rowIcon(s, t.tom2)).toBe('open');
    expect(rowIcon(s, t.pages)).toBe('repeat');
    expect(rowIcon(s, t.ulysses)).toBe('failed');
    expect(rowIcon(s, t.morning)).toBe('dropped');
    expect(rowIcon(s, t.goal)).toBe('goal');
    const folder = t.w.add(t.goal, 'note', 'Папка');
    expect(rowIcon(t.w.snapshot, folder)).toBe('folder');
    expect(rowIcon(s, 'nope')).toBe('folder');
  });

  it('dims what closed along with an ancestor below the root of the view', () => {
    const w = new World();
    const goal = w.goal();
    const folder = w.add(goal, 'note', 'Папка');
    const inner = w.add(folder, 'task', 'Внутри');
    const deeper = w.add(inner, 'task', 'Глубже');
    w.run((c) => cmd.close(c, folder, 'dropped', 'не надо'));
    // Viewing the goal: the folder is below it, so what closed with it is muted.
    expect(isDimmed(w.snapshot, inner, goal)).toBe(true);
    expect(isDimmed(w.snapshot, deeper, goal)).toBe(true);
    expect(isDimmed(w.snapshot, inner)).toBe(true);
    // The folder shows its own status, not muting.
    expect(isDimmed(w.snapshot, folder, goal)).toBe(false);
    // Entered the closed folder: it is the root of the view, its tree is drawn as usual.
    expect(isDimmed(w.snapshot, inner, folder)).toBe(false);
    expect(isDimmed(w.snapshot, deeper, folder)).toBe(false);
    // Entered a branch inside it: the closed folder is above the root.
    expect(isDimmed(w.snapshot, deeper, inner)).toBe(false);
  });

  it('draws the tree of a closed goal as usual', () => {
    const w = new World();
    const goal = w.goal();
    const folder = w.add(goal, 'note', 'Папка');
    const inner = w.add(folder, 'task', 'Внутри');
    w.run((c) => cmd.close(c, goal, 'done'));
    expect(isDimmed(w.snapshot, folder, goal)).toBe(false);
    expect(isDimmed(w.snapshot, inner, goal)).toBe(false);
    expect(isDimmed(w.snapshot, inner)).toBe(false);
    // A closed branch inside a closed goal still mutes what is below it.
    w.run((c) => cmd.reopen(c, goal));
    w.run((c) => cmd.close(c, folder, 'done'));
    w.run((c) => cmd.close(c, goal, 'done'));
    expect(isDimmed(w.snapshot, inner, goal)).toBe(true);
    expect(isDimmed(w.snapshot, inner, folder)).toBe(false);
  });

  it('does not dim what is open or hidden', () => {
    const w = new World();
    const goal = w.goal();
    const step = w.add(goal, 'task', 'Шаг');
    expect(isDimmed(w.snapshot, step, goal)).toBe(false);
    expect(isDimmed(w.snapshot, 'nope', goal)).toBe(false);
  });

  it('writes the line on the right', () => {
    const t = books();
    const s = t.w.snapshot;
    // Only direct children count: "Том 1" and "Том 2", not "Главы 6–10" inside "Том 2".
    expect(rowMeta(s, t.war, t.w.today)).toEqual({ text: 'Результат +1 · 1 из 2' });
    expect(rowMeta(s, t.anna, t.w.today)).toEqual({ text: 'Результат +1' });
    expect(rowMeta(s, t.tom2, t.w.today)).toEqual({ text: '1 шаг' });
    expect(rowMeta(s, t.ch, t.w.today)).toBeUndefined();
    expect(rowMeta(s, t.ulysses, t.w.today)).toEqual({
      text: 'не получилось: «не моё сейчас»',
      tone: 'signal',
    });
    expect(rowMeta(s, t.morning, t.w.today)).toEqual({ text: 'передумал: «не высыпаюсь»' });
    expect(rowMeta(s, t.pages, t.w.today)).toEqual({ text: '0 из 7 дней' });
    expect(rowMeta(s, t.goal, t.w.today)).toBeUndefined();
    t.w.run((c) => cmd.setRepeat(c, t.pages, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'));
    t.w.run((c) => cmd.markDone(c, t.pages, {}));
    expect(rowMeta(t.w.snapshot, t.pages, t.w.today)).toEqual({ text: 'пн–пт · 1 из 7 дней' });
    t.w.run((c) => cmd.setDue(c, t.ch, '2026-12-05'));
    expect(rowMeta(t.w.snapshot, t.ch, t.w.today)).toEqual({ text: 'срок 5 дек' });
  });

  it('writes schedules short', () => {
    expect(scheduleShort(['MO', 'TU', 'WE', 'TH', 'FR'])).toBe('пн–пт');
    expect(scheduleShort(['MO', 'WE', 'FR'])).toBe('пн ср пт');
    expect(scheduleShort(['MO', 'TU', 'TH', 'FR', 'SA'])).toBe('пн вт чт–сб');
    expect(scheduleShort(['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'])).toBe('каждый день');
  });

  it('counts days of the week and of the branch', () => {
    const t = books();
    const w = t.w;
    w.run((c) => cmd.markDone(c, t.pages, {}));
    w.now -= 3 * 86_400_000;
    w.run((c) => cmd.markDone(c, t.pages, {}));
    w.run((c) => cmd.markDone(c, t.ch, {}));
    w.now -= 10 * 86_400_000;
    w.run((c) => cmd.markDone(c, t.pages, {}));
    w.now += 13 * 86_400_000;
    expect(daysThisWeek(w.snapshot, t.pages, w.today)).toBe(2);
    expect(branchDays(w.snapshot, t.pages)).toBe(3);
    // Closing "Том 1" as done marked today, "Главы" three days ago.
    expect(branchDays(w.snapshot, t.war)).toBe(2);
    expect(branchDays(w.snapshot, t.goal)).toBe(3);
  });

  it('knows where steps fit', () => {
    const t = books();
    expect(canHoldSteps(t.w.snapshot.byId[t.war])).toBe(true);
    expect(canHoldSteps(t.w.snapshot.byId[t.pages])).toBe(false);
    expect(canHoldSteps(undefined)).toBe(false);
  });
});
