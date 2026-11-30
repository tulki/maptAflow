/** Scenarios from TZ milestone 1.9 and the design reviews. */
import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { formatHlc } from './hlc';
import { markId } from './ids';
import { merge } from './merge';
import { progress, progressHistory } from './progress';
import { replay } from './reduce';
import { validate } from './rules';
import { effectiveState } from './state';
import { nextStep, todoFor } from './todo';
import { DEVICE_B, World } from './test-utils';

describe('scenarios', () => {
  it('«Дюна»: weight 6, given up after 3 parts, counted by parts', () => {
    const w = new World();
    const books = w.goal('Прочитать 100 книг', 100);
    const dune = w.add(books, 'leading', 'Дюна');
    w.run((c) => cmd.setWeight(c, dune, 6));
    const parts = [1, 2, 3, 4, 5, 6].map((n) => w.add(dune, 'task', `Часть ${n}`));
    for (const part of parts.slice(0, 3)) w.run((c) => cmd.close(c, part, 'done'));
    w.run((c) => cmd.close(c, dune, 'failed', 'бросил после третьей части'));
    expect(w.consequences).toContainEqual(
      expect.objectContaining({ kind: 'closedAlong', open: parts.slice(3) }),
    );
    expect(progress(w.snapshot, books)).toBe(0);

    // K2: the leading becomes a folder; its failure stays; done parts become leading.
    w.run((c) => cmd.setType(c, dune, 'note'));
    expect(w.node(dune)).toMatchObject({ type: 'note', status: 'failed' });
    expect(w.node(dune)).not.toHaveProperty('weight');
    for (const part of parts.slice(0, 3)) w.run((c) => cmd.setType(c, part, 'leading'));
    expect(progress(w.snapshot, books)).toBe(3);
    expect(validate(w.snapshot)).toEqual([]);
    expect(progressHistory(w.events, books).map((p) => p.after)).toEqual([1, 2, 3]);
  });

  it('теннис: each tournament is a leading with weight 1, done or failed', () => {
    const w = new World();
    const tennis = w.goal('Выиграть 10 турниров', 10);
    const t1 = w.add(tennis, 'leading', 'Турнир в Алматы');
    const match = w.add(t1, 'task', 'Четвертьфинал');
    expect(w.node(t1).weight).toBe(1);
    // Matches inside a tournament are not counted on their own (K4).
    expect(w.attempt((c) => cmd.setType(c, match, 'leading')).ok).toBe(false);
    w.run((c) => cmd.close(c, match, 'done'));
    w.run((c) => cmd.close(c, t1, 'done'));
    const t2 = w.add(tennis, 'leading', 'Турнир в Астане');
    w.run((c) => cmd.close(c, t2, 'failed', 'проиграл в первом круге'));
    const t3 = w.add(tennis, 'leading', 'Турнир в Шымкенте');
    w.run((c) => cmd.close(c, t3, 'done'));
    expect(progress(w.snapshot, tennis)).toBe(2);
    // Closing never touches the weight: only setWeight changes it.
    expect(
      w.events.filter((e) => e.type === 'node.status').every((e) => !('weight' in e.data)),
    ).toBe(true);
    expect([t1, t2, t3].map((t) => w.node(t).weight)).toEqual([1, 1, 1]);
  });

  it('закрыл папку с повторяемой внутри и «Поднять выше»', () => {
    const w = new World();
    const books = w.goal('Прочитать 100 книг', 100);
    const habits = w.add(books, 'note', 'Привычки');
    const morning = w.add(habits, 'note', 'Утро');
    const pages = w.add(morning, 'repeat', '10 страниц в день');
    w.run((c) => cmd.setRepeat(c, pages, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'));
    expect(todoFor(w.snapshot, w.today)[0]?.items.map((i) => i.node)).toEqual([pages]);

    w.run((c) => cmd.close(c, morning, 'dropped', 'читаю вечером'));
    const along = w.consequences.find((x) => x.kind === 'closedAlong');
    expect(along).toEqual({ kind: 'closedAlong', node: morning, open: [pages], canMoveUp: true });
    expect(todoFor(w.snapshot, w.today)).toEqual([]);

    // "Move up" = move to the parent of the closed node.
    w.run((c) => cmd.move(c, pages, habits));
    expect(effectiveState(w.snapshot, pages)).toBe('active');
    expect(todoFor(w.snapshot, w.today)[0]?.items.map((i) => i.node)).toEqual([pages]);
  });

  it('цель 100/100 с открытыми ведущими: can be closed done, the rest are warned about', () => {
    const w = new World();
    const g = w.goal('100 книг', 100);
    const big = w.add(g, 'leading', 'Собрание сочинений');
    w.run((c) => cmd.setWeight(c, big, 100));
    w.run((c) => cmd.close(c, big, 'done'));
    const open = w.add(g, 'leading', 'Ещё одна');
    expect(progress(w.snapshot, g)).toBe(100);
    w.run((c) => cmd.close(c, g, 'done'));
    expect(w.consequences).toContainEqual({ kind: 'leadingNotCounted', node: g, leading: [open] });
    expect(effectiveState(w.snapshot, open)).toBe('closedWithAncestor');
  });

  it('бинарная цель без ведущих: done at any time', () => {
    const w = new World();
    const g = w.goal('Пробежать марафон', 1, 'Финишировал');
    const step = w.add(g, 'task', 'Записаться');
    expect(nextStep(w.snapshot, g, w.today)).toBe(step);
    w.run((c) => cmd.close(c, g, 'done'));
    expect(w.node(g).status).toBe('done');
    expect(progress(w.snapshot, g)).toBe(0);
  });

  it('отметка задним числом: yesterday is marked today', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r, { date: '2026-11-29', note: 'забыл отметить' }));
    const mark = w.snapshot.marks[markId(r, '2026-11-29')];
    expect(mark?.date).toBe('2026-11-29');
    expect(mark?.entries[0]?.at).toBe('2026-11-30T12:00:00+05:00');
    expect(w.snapshot.marksByDate['2026-11-29']).toEqual([mark?.id]);
  });

  it('слияние двух копий с одинаковой отметкой: one mark, both entries', () => {
    const phone = new World();
    const r = phone.add(phone.goal(), 'repeat', 'Бег');
    const laptop = new World(DEVICE_B);
    laptop.adopt(phone.events);
    phone.run((c) => cmd.markDone(c, r, { note: 'с телефона' }));
    laptop.run((c) => cmd.markDone(c, r, { note: 'с компьютера' }));
    const result = merge(phone.events, laptop.events);
    expect(result.added).toBe(1);
    const s = replay(result.events);
    expect(Object.keys(s.marks)).toEqual([markId(r, '2026-11-30')]);
    expect(s.marks[markId(r, '2026-11-30')]?.entries).toHaveLength(2);
    expect(validate(s)).toEqual([]);
  });

  it('перенос, создающий цикл при слиянии: skipped, reported, the log keeps it', () => {
    const a = new World();
    const g = a.goal();
    const x = a.add(g, 'note', 'X');
    const y = a.add(g, 'note', 'Y');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    const first = a.run((c) => cmd.move(c, x, y)).events[0]!;
    b.advance(5);
    const second = b.run((c) => cmd.move(c, y, x)).events[0]!;
    const result = merge(a.events, b.events);
    expect(result.events.map((e) => e.id)).toContain(second.id);
    const s = replay(result.events);
    expect(s.issues).toEqual([{ event: second.id, code: 'cycle' }]);
    expect(s.byId[x]?.parent).toBe(y);
    expect(first.type).toBe('node.moved');
  });

  it('часы одного устройства спешат на час: later actions still win after reading its copy', () => {
    const fast = new World(DEVICE_B);
    fast.now += 60 * 60_000; // an hour ahead
    const g = fast.goal('Цель');
    fast.run((c) => cmd.rename(c, g, 'С часов, которые спешат'));

    const normal = new World();
    normal.adopt(fast.events);
    normal.advance(1);
    const rename = normal.run((c) => cmd.rename(c, g, 'После чтения копии')).events[0]!;
    expect(rename.hlc > fast.events[fast.events.length - 1]!.hlc).toBe(true);
    expect(rename.hlc.startsWith(formatHlc(fast.now, 0).slice(0, 13))).toBe(true);

    const s = replay(merge(fast.events, normal.events).events);
    expect(s.byId[g]?.title).toBe('После чтения копии');
  });
});
