/**
 * One or more tests per rule of docs/design/model-ru.md (version 3).
 * Test names start with the rule ID.
 */
import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId } from './ids';
import { merge } from './merge';
import type { MaptaEvent, Node } from './model';
import { progress, progressHistory } from './progress';
import { replay, snapshotFrom } from './reduce';
import * as rules from './rules';
import { effectiveState, isDoneMark, openDescendants } from './state';
import { todoFor } from './todo';
import { DEVICE_B, World } from './test-utils';

const AT = '2026-11-30T12:00:00+05:00';
const raw = (n: { id: string; [field: string]: unknown }): Node =>
  ({
    parent: null,
    type: 'note',
    title: n.id,
    status: 'active',
    order: 'a0',
    created_at: AT,
    updated_at: AT,
    ...n,
  }) as Node;

const codes = (w: World) => rules.validate(w.snapshot).map((v) => v.code);

describe('D — data rules', () => {
  it('D1: a move that creates a cycle is refused; a cycle in data is reported', () => {
    const w = new World();
    const g = w.goal();
    const a = w.add(g, 'note', 'A');
    const b = w.add(a, 'note', 'B');
    expect(w.attempt((c) => cmd.move(c, a, b))).toMatchObject({
      ok: false,
      error: { code: 'cycle' },
    });
    expect(w.attempt((c) => cmd.move(c, a, a))).toMatchObject({ error: { code: 'cycle' } });
    const s = snapshotFrom({
      nodes: [raw({ id: 'x', parent: 'y' }), raw({ id: 'y', parent: 'x' })],
    });
    expect(rules.validate(s)).toEqual([
      expect.objectContaining({ code: 'tree', ids: expect.arrayContaining(['x', 'y']) }),
    ]);
  });

  it('D2: a goal is a root with target and criterion', () => {
    const w = new World();
    expect(
      w.attempt((c) => cmd.createGoal(c, { title: 'X', target: 0, criterion: 'c' })),
    ).toMatchObject({
      error: { code: 'badTarget' },
    });
    expect(
      w.attempt((c) => cmd.createGoal(c, { title: 'X', target: 1.5, criterion: 'c' })),
    ).toMatchObject({
      error: { code: 'badTarget' },
    });
    expect(
      w.attempt((c) => cmd.createGoal(c, { title: 'X', target: 1, criterion: ' ' })),
    ).toMatchObject({
      error: { code: 'emptyCriterion' },
    });
    expect(
      w.attempt((c) => cmd.createGoal(c, { title: '', target: 1, criterion: 'c' })),
    ).toMatchObject({
      error: { code: 'emptyTitle' },
    });
    const s = snapshotFrom({
      nodes: [
        raw({ id: 'p' }),
        raw({ id: 'g', parent: 'p', type: 'goal', target: 1, criterion: 'c' }),
      ],
    });
    expect(rules.validate(s).map((v) => v.code)).toContain('goal');
  });

  it('D3: repeat is always a leaf', () => {
    const w = new World();
    const g = w.goal();
    const r = w.add(g, 'repeat', '10 страниц');
    const t = w.add(g, 'task', 'Шаг');
    w.add(t, 'task', 'Подшаг');
    expect(
      w.attempt((c) => cmd.createNode(c, { parent: r, type: 'task', title: 'x' })),
    ).toMatchObject({
      error: { code: 'parentIsRepeat' },
    });
    expect(w.attempt((c) => cmd.move(c, t, r))).toMatchObject({
      error: { code: 'parentIsRepeat' },
    });
    expect(w.attempt((c) => cmd.setType(c, t, 'repeat'))).toMatchObject({
      error: { code: 'repeatWithChildren' },
    });
    const s = snapshotFrom({
      nodes: [raw({ id: 'r', type: 'repeat' }), raw({ id: 'c', parent: 'r' })],
    });
    expect(rules.validate(s).map((v) => v.code)).toContain('repeatLeaf');
  });

  it('D4: failed and dropped need a reason written by the person', () => {
    const w = new World();
    const t = w.add(w.goal(), 'task', 'Шаг');
    expect(w.attempt((c) => cmd.close(c, t, 'failed'))).toMatchObject({
      error: { code: 'reasonRequired' },
    });
    expect(w.attempt((c) => cmd.close(c, t, 'dropped', '  '))).toMatchObject({
      error: { code: 'reasonRequired' },
    });
    w.run((c) => cmd.close(c, t, 'dropped', 'не высыпаюсь'));
    expect(w.node(t)).toMatchObject({ status: 'dropped', reason: 'не высыпаюсь' });
    const s = snapshotFrom({
      nodes: [raw({ id: 'x', status: 'failed' })],
    });
    expect(rules.validate(s).map((v) => v.code)).toEqual(['reason']);
  });

  it('D5: fields only on their types; type changes clear what no longer fits', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'Шаг');
    expect(w.attempt((c) => cmd.setWeight(c, t, 2))).toMatchObject({
      error: { code: 'fieldNotForType' },
    });
    expect(w.attempt((c) => cmd.setRepeat(c, t, 'FREQ=DAILY'))).toMatchObject({
      error: { code: 'fieldNotForType' },
    });
    w.run((c) => cmd.setDue(c, t, '2026-12-05'));
    w.run((c) => cmd.setType(c, t, 'leading'));
    expect(w.node(t)).toMatchObject({ type: 'leading', weight: 1 });
    expect(w.node(t)).not.toHaveProperty('due');
    w.run((c) => cmd.setType(c, t, 'note'));
    expect(w.node(t)).not.toHaveProperty('weight');
    expect(codes(w)).toEqual([]);
    const s = snapshotFrom({
      nodes: [raw({ id: 'x', type: 'task', weight: 3 })],
    });
    expect(rules.validate(s).map((v) => v.code)).toEqual(['fieldsByType']);
  });

  it('D6: one mark per node and date; no mark on a goal', () => {
    const w = new World();
    const g = w.goal();
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r));
    w.run((c) => cmd.markDone(c, r));
    const id = markId(r, w.today);
    expect(Object.keys(w.snapshot.marks)).toEqual([id]);
    expect(w.snapshot.marks[id]?.entries).toHaveLength(2);
    expect(w.attempt((c) => cmd.markDone(c, g))).toMatchObject({ error: { code: 'markOnGoal' } });
    expect(w.attempt((c) => cmd.planToday(c, g))).toMatchObject({ error: { code: 'markOnGoal' } });
    const s = snapshotFrom({
      nodes: [raw({ id: 'g', type: 'goal', target: 1, criterion: 'c' })],
      marks: [
        { id: 'm1', node: 'n', date: '2026-11-30', entries: [] },
        { id: 'm2', node: 'n', date: '2026-11-30', entries: [] },
        { id: 'm3', node: 'g', date: '2026-11-30', entries: [] },
      ],
    });
    expect(
      rules
        .validate(s)
        .map((v) => v.code)
        .sort(),
    ).toEqual(['markOnGoal', 'oneMarkPerDay']);
  });

  it('D7: a link leads into another tree', () => {
    const goal = (id: string) => raw({ id, type: 'goal', target: 1, criterion: 'c' });
    const s = snapshotFrom({
      nodes: [
        goal('g1'),
        goal('g2'),
        raw({ id: 'a', parent: 'g1', type: 'task' }),
        raw({ id: 'ok', parent: 'g2', type: 'link', ref: 'a' }),
        raw({ id: 'bad', parent: 'g1', type: 'link', ref: 'a' }),
        raw({ id: 'folder', parent: 'g2', type: 'note' }),
      ],
    });
    expect(rules.validate(s)).toEqual([
      expect.objectContaining({ code: 'linkSameTree', ids: ['bad'] }),
    ]);
    // Moving a link into its target's tree is refused, and so is moving a target next to its link.
    expect(rules.canMove(s, 'ok', 'g1')).toMatchObject({ error: { code: 'linkSameTree' } });
    expect(rules.canMove(s, 'a', 'folder')).toMatchObject({ error: { code: 'linkSameTree' } });
  });

  it('D8: progress = weights of done leading, not removed, without a leading ancestor', () => {
    const w = new World();
    const g = w.goal('100 книг', 100);
    const war = w.add(g, 'leading', 'Война и мир');
    const dune = w.add(g, 'leading', 'Дюна');
    const hidden = w.add(g, 'leading', 'Скрытая');
    w.run((c) => cmd.setWeight(c, dune, 6));
    w.run((c) => cmd.close(c, war, 'done'));
    w.run((c) => cmd.close(c, dune, 'done'));
    w.run((c) => cmd.close(c, hidden, 'done'));
    w.run((c) => cmd.remove(c, hidden));
    expect(progress(w.snapshot, g)).toBe(7);
    // A link to a done leading counts in the link's tree.
    const other = w.goal('Другая', 10);
    const link = raw({ id: 'link', parent: other, type: 'link', ref: dune });
    const s = snapshotFrom({ nodes: [...Object.values(w.snapshot.byId), link] });
    expect(progress(s, other)).toBe(6);
  });
});

describe('G — general rules', () => {
  it('G1: IDs never change; position lives only in parent', () => {
    const w = new World();
    const g = w.goal();
    const a = w.add(g, 'note', 'A');
    const t = w.add(g, 'task', 'Шаг');
    w.run((c) => cmd.move(c, t, a));
    w.run((c) => cmd.rename(c, t, 'Новое имя'));
    w.run((c) => cmd.setType(c, t, 'leading'));
    expect(w.node(t)).toMatchObject({ id: t, parent: a, title: 'Новое имя' });
  });

  it('G2: nothing is deleted physically', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    const { events } = w.run((c) => cmd.markDone(c, r));
    const mark = markId(r, w.today);
    const entry = (events[0] as Extract<MaptaEvent, { type: 'mark.entry.added' }>).data.entry.id;
    w.run((c) => cmd.removeEntry(c, mark, entry));
    w.run((c) => cmd.removeMark(c, mark));
    w.run((c) => cmd.remove(c, r));
    expect(w.snapshot.byId[r]?.removed).toBe(true);
    expect(w.snapshot.marks[mark]).toMatchObject({ removed: true, entries: [{ removed: true }] });
  });

  it('G3: unknown fields and extensions survive commands', () => {
    const w = new World();
    const g = w.goal();
    const node = { ...w.node(g), 'x-later': 'kept', ext: { 'x-app': 1 } } as unknown as Node;
    w.snapshot = snapshotFrom({ nodes: [node] });
    w.run((c) => cmd.rename(c, g, 'Другое'));
    w.run((c) => cmd.close(c, g, 'dropped', 'причина'));
    expect(w.node(g)).toMatchObject({ 'x-later': 'kept', ext: { 'x-app': 1 }, title: 'Другое' });
  });

  it('G4: the mark date is the local date of the person', () => {
    const w = new World(undefined, Date.UTC(2026, 10, 30, 21, 0)); // 02:00 on 1 Dec in Almaty
    const r = w.add(w.goal(), 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r));
    expect(Object.values(w.snapshot.marks)[0]?.date).toBe('2026-12-01');
  });

  it('G5: the format holds states the app avoids (leading in leading after a merge)', () => {
    const a = new World();
    const g = a.goal('Книги', 10);
    const dune = a.add(g, 'note', 'Дюна');
    const part = a.add(dune, 'task', 'Часть 1');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    a.run((c) => cmd.setType(c, dune, 'leading'));
    b.run((c) => cmd.setType(c, part, 'leading'));
    b.run((c) => cmd.close(c, part, 'done'));
    const merged = replay(merge(a.events, b.events).events);
    expect(merged.byId[part]?.type).toBe('leading');
    expect(rules.validate(merged).map((v) => v.code)).toContain('leadingInLeading');
    expect(progress(merged, g)).toBe(0); // only the upper leading counts, and it is open
  });

  it('G6: immediate consequences are logged with the action; replay creates no events', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    w.run((c) => cmd.close(c, folder, 'done'));
    const { events } = w.run((c) =>
      cmd.createNode(c, { parent: folder, type: 'task', title: 'Новый' }),
    );
    expect(events.map((e) => e.type)).toEqual(['node.created', 'node.status']);
    const count = w.events.length;
    const rebuilt = replay(w.events);
    expect(w.events).toHaveLength(count);
    expect(rebuilt.byId).toEqual(w.snapshot.byId);
    expect(rebuilt.marks).toEqual(w.snapshot.marks);
  });
});

describe('C — closing', () => {
  it('C1: closing changes only the node; descendants are closed with it', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    const t = w.add(folder, 'task', 'Шаг');
    const { events } = w.run((c) => cmd.close(c, folder, 'done'));
    expect(events.map((e) => e.target)).toEqual([folder]);
    expect(w.node(t).status).toBe('active');
    expect(effectiveState(w.snapshot, t)).toBe('closedWithAncestor');
  });

  it('C2: "Closed along" lists open descendants, repeats first; "Move up" goes to the parent', () => {
    const w = new World();
    const g = w.goal();
    const top = w.add(g, 'note', 'Чтение');
    const folder = w.add(top, 'note', 'Утро');
    const t = w.add(folder, 'task', 'Шаг');
    const r = w.add(folder, 'repeat', '10 страниц');
    const done = w.add(folder, 'task', 'Сделано');
    w.run((c) => cmd.close(c, done, 'done'));
    w.run((c) => cmd.close(c, folder, 'dropped', 'не высыпаюсь'));
    expect(w.consequences).toContainEqual({
      kind: 'closedAlong',
      node: folder,
      open: [r, t],
      canMoveUp: true,
    });
    w.run((c) => cmd.move(c, r, top));
    expect(effectiveState(w.snapshot, r)).toBe('active');
  });

  it('C2: open descendants of a closed direct child of the goal can move up into the goal', () => {
    const w = new World();
    const g = w.goal();
    const top = w.add(g, 'note', 'Чтение');
    const r = w.add(top, 'repeat', '10 страниц');
    w.run((c) => cmd.close(c, top, 'dropped', 'другое'));
    expect(w.consequences).toContainEqual({
      kind: 'closedAlong',
      node: top,
      open: [r],
      canMoveUp: true,
    });
    w.run((c) => cmd.move(c, r, g));
    expect(w.node(r).parent).toBe(g);
    expect(effectiveState(w.snapshot, r)).toBe('active');
  });

  it('C2: closing the goal itself offers no "Move up"', () => {
    const w = new World();
    const g = w.goal('Марафон', 1);
    const t = w.add(g, 'task', 'Записаться');
    w.run((c) => cmd.close(c, g, 'dropped', 'отпускаю'));
    expect(w.consequences).toContainEqual({
      kind: 'closedAlong',
      node: g,
      open: [t],
      canMoveUp: false,
    });
  });

  it('C3: open leading inside do not block closing, with a warning', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Серия');
    const l = w.add(folder, 'leading', 'Том 1');
    expect(w.run((c) => cmd.close(c, folder, 'done')).consequences).toContainEqual({
      kind: 'leadingNotCounted',
      node: folder,
      leading: [l],
    });
  });

  it('C4: nothing closes upwards on its own', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    const t = w.add(folder, 'task', 'Единственный шаг');
    w.run((c) => cmd.close(c, t, 'done'));
    expect(w.node(folder).status).toBe('active');
    expect(w.node(g).status).toBe('active');
  });

  it('C5: the hint shows when no task or leading inside is open and one is done', async () => {
    const { allInsideDone } = await import('./state');
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    expect(allInsideDone(w.snapshot, folder)).toBe(false);
    const a = w.add(folder, 'task', 'A');
    const b = w.add(folder, 'leading', 'B');
    const c = w.add(folder, 'task', 'C');
    w.add(folder, 'repeat', 'R');
    w.run((x) => cmd.close(x, b, 'failed', 'не вышло'));
    w.run((x) => cmd.close(x, c, 'dropped', 'гипотеза'));
    // Only failed and dropped: nothing is done yet.
    expect(allInsideDone(w.snapshot, folder)).toBe(false);
    w.run((x) => cmd.close(x, a, 'done'));
    // Failed and dropped do not block the hint; open repeat and note do not count.
    expect(allInsideDone(w.snapshot, folder)).toBe(true);
    w.add(folder, 'task', 'D');
    expect(allInsideDone(w.snapshot, folder)).toBe(false);
  });

  it('C6: adding or moving into a closed node reopens it; siblings keep their status', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    const failed = w.add(folder, 'task', 'Провал');
    w.run((c) => cmd.close(c, failed, 'failed', 'не вышло'));
    w.run((c) => cmd.close(c, folder, 'done'));
    w.add(folder, 'task', 'Новый');
    expect(w.consequences).toEqual([{ kind: 'reopened', nodes: [folder] }]);
    expect(w.node(folder).status).toBe('active');
    expect(w.node(failed).status).toBe('failed');
    const other = w.add(g, 'task', 'Другой');
    w.run((c) => cmd.close(c, folder, 'done'));
    w.run((c) => cmd.move(c, other, folder));
    expect(w.consequences).toEqual([{ kind: 'reopened', nodes: [folder] }]);
  });

  it('C6: every closed ancestor up to the first open one reopens, the goal included', () => {
    const w = new World();
    const g = w.goal('Цель', 1);
    const top = w.add(g, 'note', 'Верх');
    const middle = w.add(top, 'note', 'Середина');
    const leaf = w.add(middle, 'note', 'Низ');
    w.run((c) => cmd.close(c, middle, 'dropped', 'старое'));
    w.run((c) => cmd.close(c, leaf, 'done'));
    w.run((c) => cmd.close(c, g, 'done'));
    // top is open, so the walk stops there and the goal stays closed.
    const { events } = w.run((c) =>
      cmd.createNode(c, { parent: leaf, type: 'task', title: 'Новый' }),
    );
    expect(events.map((e) => [e.type, e.target])).toEqual([
      ['node.created', events[0]!.target],
      ['node.status', leaf],
      ['node.status', middle],
    ]);
    expect(w.consequences).toEqual([{ kind: 'reopened', nodes: [leaf, middle] }]);
    expect(w.node(g).status).toBe('done');
    // With every ancestor closed, the goal reopens too.
    w.run((c) => cmd.close(c, top, 'done'));
    w.run((c) => cmd.close(c, middle, 'done'));
    w.add(middle, 'task', 'Ещё');
    expect(w.consequences).toEqual([{ kind: 'reopened', nodes: [middle, top, g] }]);
    expect(effectiveState(w.snapshot, middle)).toBe('active');
  });

  it('C7: leading and goal are not closed by a tap in the to-do list', () => {
    const w = new World();
    const g = w.goal();
    const l = w.add(g, 'leading', 'Ведущая');
    const t = w.add(g, 'task', 'Шаг');
    w.run((c) => cmd.markDone(c, l, { fromTodo: true }));
    w.run((c) => cmd.markDone(c, t, { fromTodo: true }));
    expect(w.node(l).status).toBe('active');
    expect(w.node(t).status).toBe('done');
  });

  it('C8: goal done only at progress ≥ target, or without leading; failed/dropped always', () => {
    const w = new World();
    const g = w.goal('Две книги', 2);
    const a = w.add(g, 'leading', 'A');
    w.run((c) => cmd.close(c, a, 'done'));
    expect(w.attempt((c) => cmd.close(c, g, 'done'))).toMatchObject({
      error: { code: 'goalNotReached' },
    });
    expect(w.attempt((c) => cmd.close(c, g, 'failed', 'передумал')).ok).toBe(true);
    const binary = w.goal('Пробежать марафон', 1);
    w.add(binary, 'task', 'Купить кроссовки');
    expect(w.attempt((c) => cmd.close(c, binary, 'done')).ok).toBe(true);
  });

  it('C9: any closed node can be reopened; "Continue" = reopen + new target', () => {
    const w = new World();
    const g = w.goal('Книга', 1);
    const l = w.add(g, 'leading', 'Книга');
    w.run((c) => cmd.close(c, l, 'done'));
    w.run((c) => cmd.close(c, g, 'done'));
    w.run((c) => cmd.continueGoal(c, g, 5));
    expect(w.node(g)).toMatchObject({ status: 'active', target: 5 });
    w.run((c) => cmd.reopen(c, l));
    expect(w.node(l).status).toBe('active');
    expect(w.attempt((c) => cmd.reopen(c, l))).toMatchObject({ error: { code: 'alreadyActive' } });
    expect(w.events.filter((e) => e.type === 'node.status')).toHaveLength(4);
  });

  it('C10: a closed goal stays closed when its progress changes later', () => {
    const w = new World();
    const g = w.goal('Книга', 1);
    const l = w.add(g, 'leading', 'Книга');
    w.run((c) => cmd.close(c, l, 'done'));
    w.run((c) => cmd.close(c, g, 'done'));
    w.run((c) => cmd.reopen(c, l));
    expect(w.node(g).status).toBe('done');
    expect(progress(w.snapshot, g)).toBe(0);
    expect(progressHistory(w.events, g).map((p) => [p.before, p.after])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('C11: note and repeat close as done or dropped; task, leading, goal — all', () => {
    expect(rules.allowedStatuses('note')).toEqual(['done', 'dropped']);
    expect(rules.allowedStatuses('repeat')).toEqual(['done', 'dropped']);
    expect(rules.allowedStatuses('task')).toEqual(['done', 'failed', 'dropped']);
    expect(rules.allowedStatuses('leading')).toEqual(['done', 'failed', 'dropped']);
    expect(rules.allowedStatuses('goal')).toEqual(['done', 'failed', 'dropped']);
    expect(rules.allowedStatuses('link')).toEqual([]);
    const w = new World();
    const n = w.add(w.goal(), 'note', 'Мысль');
    expect(w.attempt((c) => cmd.close(c, n, 'failed', 'x'))).toMatchObject({
      error: { code: 'statusNotAllowed' },
    });
  });
});

describe('K — counting', () => {
  it('K1: no partial credit — failed or dropped leading gives 0', () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const l = w.add(g, 'leading', 'Дюна');
    w.run((c) => cmd.setWeight(c, l, 6));
    w.run((c) => cmd.close(c, l, 'failed', 'бросил'));
    expect(progress(w.snapshot, g)).toBe(0);
  });

  it('K2: to count parts, make the leading a note (its status stays) and the parts leading', () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const dune = w.add(g, 'leading', 'Дюна');
    const part = w.add(dune, 'task', 'Часть 1');
    w.run((c) => cmd.close(c, part, 'done'));
    w.run((c) => cmd.close(c, dune, 'failed', 'бросил'));
    w.run((c) => cmd.setType(c, dune, 'note'));
    expect(w.node(dune)).toMatchObject({ type: 'note', status: 'failed' });
    w.run((c) => cmd.setType(c, part, 'leading'));
    expect(progress(w.snapshot, g)).toBe(1);
  });

  it('K3: making a done node leading asks "Count it?"', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'Шаг');
    expect(rules.needsCountConfirmation(w.snapshot, t, 'leading')).toBe(false);
    w.run((c) => cmd.close(c, t, 'done'));
    expect(rules.needsCountConfirmation(w.snapshot, t, 'leading')).toBe(true);
    expect(rules.needsCountConfirmation(w.snapshot, t, 'note')).toBe(false);
  });

  it('K4: no leading switch inside a leading; a node with leading inside cannot become leading', () => {
    const w = new World();
    const g = w.goal();
    const l = w.add(g, 'leading', 'Турнир');
    const match = w.add(l, 'task', 'Матч');
    expect(w.attempt((c) => cmd.setType(c, match, 'leading'))).toMatchObject({
      error: { code: 'leadingInsideLeading' },
    });
    expect(
      w.attempt((c) => cmd.createNode(c, { parent: match, type: 'leading', title: 'x' })),
    ).toMatchObject({
      error: { code: 'leadingInsideLeading' },
    });
    const folder = w.add(g, 'note', 'Серия');
    w.add(folder, 'leading', 'Часть');
    expect(w.attempt((c) => cmd.setType(c, folder, 'leading'))).toMatchObject({
      error: { code: 'leadingContainsLeading' },
    });
    expect(w.attempt((c) => cmd.move(c, folder, l))).toMatchObject({
      error: { code: 'leadingInsideLeading' },
    });
  });

  it('K5: every change of progress is in the goal history as before → after, because…', () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const a = w.add(g, 'leading', 'A');
    const b = w.add(g, 'leading', 'B');
    w.run((c) => cmd.close(c, a, 'done'));
    w.run((c) => cmd.setWeight(c, b, 3));
    w.run((c) => cmd.close(c, b, 'done'));
    w.run((c) => cmd.remove(c, a));
    expect(progressHistory(w.events, g).map((p) => [p.before, p.after, p.cause])).toEqual([
      [0, 1, a],
      [1, 4, b],
      [4, 3, a],
    ]);
  });

  it('K6: a done goal is a milestone and stays in the data for the shelf', () => {
    const w = new World();
    const g = w.goal('Марафон', 1);
    w.run((c) => cmd.close(c, g, 'done'));
    expect(effectiveState(w.snapshot, g)).toBe('done');
    expect(w.node(g).closed_at).toBe('2026-11-30T12:00:00+05:00');
  });
});

describe('T — to-do list and marks', () => {
  it('T1: any node except a goal can be marked, in any status', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'Шаг');
    w.run((c) => cmd.close(c, t, 'dropped', 'гипотеза'));
    expect(w.attempt((c) => cmd.markDone(c, t)).ok).toBe(true);
  });

  it('T2: "Add to today" creates a planned mark without entries, once', () => {
    const w = new World();
    const t = w.add(w.goal(), 'task', 'Шаг');
    w.run((c) => cmd.planToday(c, t));
    const mark = w.snapshot.marks[markId(t, w.today)];
    expect(mark?.entries).toEqual([]);
    expect(isDoneMark(mark!)).toBe(false);
    expect(w.attempt((c) => cmd.planToday(c, t))).toMatchObject({
      error: { code: 'alreadyPlanned' },
    });
  });

  it('T3: a tap adds an entry; for a task it also sets done', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'Шаг');
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, t, { fromTodo: true }));
    w.run((c) => cmd.markDone(c, r, { fromTodo: true }));
    expect(w.node(t).status).toBe('done');
    expect(w.node(r).status).toBe('active');
    expect(w.snapshot.marks[markId(r, w.today)]?.entries).toHaveLength(1);
  });

  it("T4: closing a task or leading as done adds an entry to today's mark", () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const l = w.add(g, 'leading', 'Книга');
    w.run((c) => cmd.planToday(c, l));
    w.run((c) => cmd.close(c, l, 'done'));
    expect(w.snapshot.marks[markId(l, w.today)]?.entries).toHaveLength(1);
    const n = w.add(g, 'note', 'Папка');
    w.run((c) => cmd.close(c, n, 'done'));
    expect(w.snapshot.marks[markId(n, w.today)]).toBeUndefined();
  });

  it('T5: a second tap the same day is a new entry in the same mark', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r));
    w.advance(60);
    w.run((c) => cmd.markDone(c, r, { note: 'вечер' }));
    const entries = w.snapshot.marks[markId(r, w.today)]?.entries ?? [];
    expect(entries.map((e) => e.at)).toEqual([
      '2026-11-30T12:00:00+05:00',
      '2026-11-30T13:00:00+05:00',
    ]);
    expect(entries[1]?.note).toBe('вечер');
  });

  it('T6: any other day can be marked, past or future', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r, { date: '2026-11-01' }));
    w.run((c) => cmd.markDone(c, r, { date: '2027-01-01' }));
    expect(
      Object.values(w.snapshot.marks)
        .map((m) => m.date)
        .sort(),
    ).toEqual(['2026-11-01', '2027-01-01']);
    expect(w.attempt((c) => cmd.markDone(c, r, { date: '2026-02-30' }))).toMatchObject({
      error: { code: 'badDate' },
    });
  });

  it('T7: a missed scheduled repeat leaves no trace', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    w.run((c) => cmd.setRepeat(c, r, 'FREQ=DAILY'));
    const before = w.events.length;
    expect(todoFor(w.snapshot, '2026-11-29')[0]?.items[0]?.node).toBe(r);
    expect(todoFor(w.snapshot, '2026-11-30')[0]?.items[0]?.entries).toEqual([]);
    expect(w.events).toHaveLength(before);
    expect(Object.keys(w.snapshot.marks)).toEqual([]);
  });

  it('T8: a planned mark without entries is not shown after its date', () => {
    const w = new World();
    const t = w.add(w.goal(), 'note', 'Мысль');
    w.run((c) => cmd.planToday(c, t));
    expect(todoFor(w.snapshot, '2026-11-30')).toHaveLength(1);
    expect(todoFor(w.snapshot, '2026-12-01')).toEqual([]);
  });

  it('T9: toward defaults to the previous mark of the node and never points to a goal', () => {
    const w = new World();
    const g = w.goal();
    const war = w.add(g, 'leading', 'Война и мир');
    const r = w.add(g, 'repeat', '10 страниц');
    w.run((c) => cmd.markDone(c, r, { date: '2026-11-29', toward: war }));
    w.run((c) => cmd.markDone(c, r));
    const today = markId(r, w.today);
    expect(w.snapshot.marks[today]?.toward).toBe(war);
    expect(w.snapshot.marksByToward[war]).toHaveLength(2);
    expect(w.attempt((c) => cmd.setToward(c, today, g))).toMatchObject({
      error: { code: 'towardGoal' },
    });
    expect(w.attempt((c) => cmd.markDone(c, r, { toward: g }))).toMatchObject({
      error: { code: 'towardGoal' },
    });
    w.run((c) => cmd.setToward(c, today, null));
    expect(w.snapshot.marks[today]).not.toHaveProperty('toward');
  });

  it('T10: a past due date is shown as "due was", without changing anything', () => {
    const w = new World();
    const t = w.add(w.goal(), 'task', 'Сдать');
    w.run((c) => cmd.setDue(c, t, '2026-11-28'));
    expect(todoFor(w.snapshot, w.today)[0]?.items[0]).toMatchObject({
      node: t,
      reasons: ['due'],
      overdue: '2026-11-28',
    });
  });

  it('T11: a mark or an entry can be hidden', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    const { events } = w.run((c) => cmd.markDone(c, r));
    const mark = markId(r, w.today);
    const entry = (events[0] as Extract<MaptaEvent, { type: 'mark.entry.added' }>).data.entry.id;
    w.run((c) => cmd.removeEntry(c, mark, entry));
    expect(isDoneMark(w.snapshot.marks[mark]!)).toBe(false);
    w.run((c) => cmd.restoreEntry(c, mark, entry));
    w.run((c) => cmd.removeMark(c, mark));
    expect(todoFor(w.snapshot, w.today)).toEqual([]);
    w.run((c) => cmd.restoreMark(c, mark));
    expect(isDoneMark(w.snapshot.marks[mark]!)).toBe(true);
  });
});

describe('S — structure', () => {
  it('S1: moves are allowed unless they break D1, D3, D7, K4; goals do not move', () => {
    const w = new World();
    const g = w.goal();
    const other = w.goal('Другая');
    const a = w.add(g, 'task', 'A');
    expect(w.attempt((c) => cmd.move(c, g, other))).toMatchObject({
      error: { code: 'goalCannotMove' },
    });
    w.run((c) => cmd.move(c, a, other));
    expect(w.node(a).parent).toBe(other);
  });

  it('S2: type changes are allowed except to/from goal, children → repeat, and K4', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'Шаг');
    expect(w.attempt((c) => cmd.setType(c, g, 'note'))).toMatchObject({
      error: { code: 'goalTypeFixed' },
    });
    expect(rules.canSetType(w.snapshot, t, 'goal')).toMatchObject({
      error: { code: 'goalTypeFixed' },
    });
    for (const type of ['note', 'repeat', 'leading', 'task'] as const) {
      w.run((c) => cmd.setType(c, t, type));
      expect(w.node(t).type).toBe(type);
    }
  });

  it('S3: "Delete" hides; after a merge, hidden nodes that got new content are offered back', () => {
    const a = new World();
    const g = a.goal();
    const folder = a.add(g, 'note', 'Папка');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    a.run((c) => cmd.remove(c, folder));
    expect(effectiveState(a.snapshot, folder)).toBe('removed');
    b.add(folder, 'task', 'Новое с телефона');
    const result = merge(a.events, b.events);
    expect(result.removedWithNewContent).toEqual([folder]);
    expect(replay(result.events).byId[folder]?.removed).toBe(true);
  });
});

describe('Y — sync', () => {
  it('Y1: a conflict on one field is won by the later HLC', () => {
    const a = new World();
    const g = a.goal('Цель');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    b.advance(1);
    b.run((c) => cmd.rename(c, g, 'С телефона'));
    a.advance(2);
    a.run((c) => cmd.rename(c, g, 'С компьютера'));
    const result = merge(a.events, b.events);
    expect(result.conflicts).toBe(1);
    expect(replay(result.events).byId[g]?.title).toBe('С компьютера');
  });

  it('Y2: a move that creates a cycle is skipped and reported', () => {
    const a = new World();
    const g = a.goal();
    const x = a.add(g, 'note', 'X');
    const y = a.add(g, 'note', 'Y');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    a.run((c) => cmd.move(c, x, y));
    b.advance(1);
    b.run((c) => cmd.move(c, y, x));
    const s = replay(merge(a.events, b.events).events);
    expect(s.issues.map((i) => i.code)).toEqual(['cycle']);
    expect(rules.validate(s)).toEqual([]);
    expect(s.byId[x]?.parent).toBe(y);
    expect(s.byId[y]?.parent).toBe(g);
  });

  it('Y3: invariant violations after a merge are reported, not repaired', () => {
    const a = new World();
    const g = a.goal();
    const t = a.add(g, 'task', 'Шаг');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    a.run((c) => cmd.setType(c, t, 'repeat'));
    b.add(t, 'task', 'Подшаг');
    const s = replay(merge(a.events, b.events).events);
    expect(rules.validate(s).map((v) => v.code)).toEqual(['repeatLeaf']);
    expect(s.byId[t]?.type).toBe('repeat');
    expect(s.childrenByParent[t]).toHaveLength(1);
  });

  it('Y4: entries of the same mark from two copies are united', () => {
    const a = new World();
    const r = a.add(a.goal(), 'repeat', 'Бег');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    a.run((c) => cmd.markDone(c, r, { note: 'утро' }));
    b.run((c) => cmd.markDone(c, r, { note: 'вечер' }));
    const s = replay(merge(a.events, b.events).events);
    const marks = Object.values(s.marks);
    expect(marks).toHaveLength(1);
    expect(marks[0]?.entries.map((e) => e.note).sort()).toEqual(['вечер', 'утро']);
  });

  it('Y4: merging the same copies twice gives the same result', () => {
    const a = new World();
    a.add(a.goal(), 'repeat', 'Бег');
    const b = new World(DEVICE_B);
    b.adopt(a.events);
    b.add(Object.keys(b.snapshot.byId)[0]!, 'task', 'x');
    const once = merge(a.events, b.events);
    const twice = merge(once.events, b.events);
    expect(twice.events).toEqual(once.events);
    expect(twice.added).toBe(0);
    expect(replay(twice.events)).toEqual(replay(once.events));
  });
});

describe('Closed along through a closed branch', () => {
  it('lists only descendants that this close actually closes', () => {
    const w = new World();
    const g = w.goal();
    const folder = w.add(g, 'note', 'Папка');
    const inner = w.add(folder, 'note', 'Уже закрыта');
    w.add(inner, 'repeat', 'Внутри закрытой');
    w.run((c) => cmd.close(c, inner, 'dropped', 'старое'));
    expect(openDescendants(w.snapshot, folder)).toEqual([]);
  });
});

describe('wording of messages (docs/design/v2 §3)', () => {
  it('speaks of пункты, результаты and привычки', () => {
    const w = new World();
    const g = w.goal();
    const result = w.add(g, 'leading', 'Турнир');
    const habit = w.add(g, 'repeat', 'Бег');
    const step = w.add(result, 'task', 'Матч');
    const message = (r: { ok: boolean; error?: { message: string } }) => r.error?.message;
    expect(message(w.attempt((c) => cmd.rename(c, 'nope', 'x')))).toBe('Пункт не найден.');
    expect(
      message(w.attempt((c) => cmd.createNode(c, { parent: habit, type: 'task', title: 'x' }))),
    ).toBe('Внутрь привычки «Бег» ничего не добавить.');
    expect(message(w.attempt((c) => cmd.setType(c, step, 'leading')))).toBe(
      'Внутри результата «Турнир» шаги засчитываются вместе с ним.',
    );
    expect(message(w.attempt((c) => cmd.markDone(c, g)))).toBe(
      'Цель не отмечается — отмечайте шаги и привычки внутри неё.',
    );
    expect(message(w.attempt((c) => cmd.setWeight(c, step, 2)))).toBe(
      'Вес бывает только у типа «результат».',
    );
    expect(message(w.attempt((c) => cmd.reopen(c, step)))).toBe('Пункт «Матч» и так открыт.');
    const all = [
      ...rules.validate(
        snapshotFrom({
          nodes: [
            raw({ id: 'x', parent: 'y' }),
            raw({ id: 'y', parent: 'x' }),
            raw({ id: 'r', type: 'repeat' }),
            raw({ id: 'c', parent: 'r' }),
          ],
        }),
      ),
    ].map((v) => v.message);
    expect(all).toEqual([
      'Пункты ссылаются друг на друга по кругу.',
      'Внутри привычки «r» есть пункты.',
    ]);
    for (const text of all) expect(text).not.toMatch(/ведущ|повторя|нод[аеыуо]|гипотез/i);
  });
});
