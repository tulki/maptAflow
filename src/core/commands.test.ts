import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId, textHash } from './ids';
import type { GoalNode, MaptaEvent } from './model';
import { DEVICE_A, World } from './test-utils';

const entryOf = (events: MaptaEvent[]) =>
  (
    events.find((e) => e.type === 'mark.entry.added') as Extract<
      MaptaEvent,
      { type: 'mark.entry.added' }
    >
  ).data.entry.id;

describe('commands', () => {
  it('stamp events with at, hlc, device and increasing hlc', () => {
    const w = new World();
    const g = w.goal();
    const { events } = w.run((c) =>
      cmd.createNode(c, { parent: g, type: 'leading', title: ' Книга ' }),
    );
    expect(events[0]).toMatchObject({ at: '2026-11-30T12:00:00+05:00', device: DEVICE_A });
    expect(w.events[0]!.hlc < events[0]!.hlc).toBe(true);
    expect(w.node(events[0]!.target)).toMatchObject({
      title: 'Книга',
      weight: 1,
      status: 'active',
    });
  });

  it('use the injected id generator', () => {
    const w = new World();
    let n = 0;
    const result = cmd.createGoal(
      { ...w.ctx, newId: () => `id-${++n}` },
      { title: 'Цель', target: 1, criterion: 'c', why: '  ' },
    );
    expect(result.ok && result.events[0]).toMatchObject({ id: 'id-2', target: 'id-1' });
    expect(result.ok && result.events[0]!.data).not.toHaveProperty('why');
  });

  it('place new nodes last, or at the given order', () => {
    const w = new World();
    const g = w.goal();
    const a = w.add(g, 'task', 'A');
    const b = w.add(g, 'task', 'B');
    const first = w.run((c) =>
      cmd.createNode(c, { parent: g, type: 'task', title: 'Z', order: 'Zz' }),
    ).events[0]!.target;
    expect(w.snapshot.childrenByParent[g]).toEqual([first, a, b]);
    w.run((c) => cmd.move(c, a, g));
    expect(w.snapshot.childrenByParent[g]).toEqual([first, b, a]);
    const second = w.goal('Вторая');
    expect(w.snapshot.childrenByParent['']).toEqual([g, second]);
  });

  it('rename and edit notes, goal fields and why', () => {
    const w = new World();
    const g = w.goal('Цель', 1);
    expect(w.attempt((c) => cmd.rename(c, g, ' '))).toMatchObject({
      error: { code: 'emptyTitle' },
    });
    expect(w.attempt((c) => cmd.rename(c, 'nope', 'x'))).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(w.run((c) => cmd.rename(c, g, 'Цель')).events).toEqual([]);
    w.run((c) => cmd.editNotes(c, g, 'заметка'));
    expect(w.node(g).notes).toBe('заметка');
    w.run((c) => cmd.editNotes(c, g, ''));
    expect(w.node(g)).not.toHaveProperty('notes');
    expect(w.run((c) => cmd.editNotes(c, g, '')).events).toEqual([]);
    expect(w.attempt((c) => cmd.editNotes(c, 'nope', 'x')).ok).toBe(false);

    w.run((c) =>
      cmd.editGoal(c, g, { title: 'Новая', target: 3, criterion: 'Критерий', why: 'Зачем' }),
    );
    expect(w.node(g) as GoalNode).toMatchObject({
      title: 'Новая',
      target: 3,
      criterion: 'Критерий',
      why: 'Зачем',
    });
    w.run((c) => cmd.editGoal(c, g, { why: '' }));
    expect(w.node(g)).not.toHaveProperty('why');
    expect(w.run((c) => cmd.editGoal(c, g, { target: 3 })).events).toEqual([]);
    expect(w.attempt((c) => cmd.editGoal(c, g, { title: ' ' }))).toMatchObject({
      error: { code: 'emptyTitle' },
    });
    expect(w.attempt((c) => cmd.editGoal(c, g, { criterion: '' }))).toMatchObject({
      error: { code: 'emptyCriterion' },
    });
    expect(w.attempt((c) => cmd.editGoal(c, g, { target: 0 }))).toMatchObject({
      error: { code: 'badTarget' },
    });
    const t = w.add(g, 'task', 'Шаг');
    expect(w.attempt((c) => cmd.editGoal(c, t, { target: 2 }))).toMatchObject({
      error: { code: 'fieldNotForType' },
    });
  });

  it('set weight, schedule and due with validation', () => {
    const w = new World();
    const g = w.goal();
    const l = w.add(g, 'leading', 'L');
    const r = w.add(g, 'repeat', 'R');
    const t = w.add(g, 'task', 'T');
    expect(w.attempt((c) => cmd.setWeight(c, l, 0))).toMatchObject({
      error: { code: 'badWeight' },
    });
    w.run((c) => cmd.setWeight(c, l, 4));
    expect(w.node(l)).toMatchObject({ weight: 4 });
    expect(w.attempt((c) => cmd.setRepeat(c, r, 'FREQ=MONTHLY'))).toMatchObject({
      error: { code: 'badRepeat' },
    });
    w.run((c) => cmd.setRepeat(c, r, 'FREQ=WEEKLY;BYDAY=MO,FR'));
    w.run((c) => cmd.setRepeat(c, r, null));
    expect(w.node(r)).not.toHaveProperty('repeat');
    expect(w.attempt((c) => cmd.setDue(c, t, '2026-13-01'))).toMatchObject({
      error: { code: 'badDate' },
    });
    w.run((c) => cmd.setDue(c, t, '2026-12-01'));
    w.run((c) => cmd.setDue(c, t, null));
    expect(w.node(t)).not.toHaveProperty('due');
    expect(w.attempt((c) => cmd.setDue(c, 'nope', null))).toMatchObject({
      error: { code: 'notFound' },
    });
  });

  it('change type, keeping fields that still fit and refusing what is not allowed', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'T');
    expect(w.run((c) => cmd.setType(c, t, 'task')).events).toEqual([]);
    w.run((c) => cmd.setType(c, t, 'leading'));
    w.run((c) => cmd.setWeight(c, t, 5));
    w.run((c) => cmd.setType(c, t, 'note'));
    w.run((c) => cmd.setType(c, t, 'repeat'));
    w.run((c) => cmd.setRepeat(c, t, 'FREQ=DAILY'));
    const { events } = w.run((c) => cmd.setType(c, t, 'task'));
    expect(events[0]!.data).toEqual({ from: 'repeat', to: 'task', repeat: null });
    expect(w.attempt((c) => cmd.setType(c, 'nope', 'task'))).toMatchObject({
      error: { code: 'notFound' },
    });
  });

  it('refuse to create nodes in bad places', () => {
    const w = new World();
    const g = w.goal();
    const ctx = w.ctx;
    expect(cmd.createNode(ctx, { parent: 'nope', type: 'task', title: 'x' })).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(cmd.createNode(ctx, { parent: g, type: 'task', title: ' ' })).toMatchObject({
      error: { code: 'emptyTitle' },
    });
    expect(cmd.createNode(ctx, { parent: g, type: 'goal' as 'task', title: 'x' })).toMatchObject({
      error: { code: 'typeNotAllowed' },
    });
    const folder = w.add(g, 'note', 'Папка');
    w.run((c) => cmd.remove(c, folder));
    expect(
      w.attempt((c) => cmd.createNode(c, { parent: folder, type: 'task', title: 'x' })),
    ).toMatchObject({
      error: { code: 'removed' },
    });
    expect(w.attempt((c) => cmd.remove(c, folder))).toMatchObject({ error: { code: 'removed' } });
    w.run((c) => cmd.restore(c, folder));
    expect(w.attempt((c) => cmd.restore(c, folder))).toMatchObject({
      error: { code: 'notRemoved' },
    });
    expect(w.attempt((c) => cmd.remove(c, 'nope')).ok).toBe(false);
    expect(w.attempt((c) => cmd.restore(c, 'nope')).ok).toBe(false);
  });

  it('refuse to close what is closed, hidden or missing', () => {
    const w = new World();
    const g = w.goal();
    const t = w.add(g, 'task', 'T');
    w.run((c) => cmd.close(c, t, 'done', 'просто так'));
    expect(w.node(t)).toMatchObject({ reason: 'просто так' });
    expect(w.attempt((c) => cmd.close(c, t, 'failed', 'x'))).toMatchObject({
      error: { code: 'notActive' },
    });
    expect(w.attempt((c) => cmd.close(c, 'nope', 'done'))).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(w.attempt((c) => cmd.reopen(c, 'nope'))).toMatchObject({ error: { code: 'notFound' } });
    expect(w.attempt((c) => cmd.continueGoal(c, g, 0))).toMatchObject({
      error: { code: 'badTarget' },
    });
    w.run((c) => cmd.continueGoal(c, g, 2));
    expect(w.node(g)).toMatchObject({ status: 'active', target: 2 });
  });

  it('plan today restores a hidden mark instead of creating a second one', () => {
    const w = new World();
    const t = w.add(w.goal(), 'task', 'T');
    w.run((c) => cmd.planToday(c, t));
    const id = markId(t, w.today);
    w.run((c) => cmd.removeMark(c, id));
    expect(w.run((c) => cmd.removeMark(c, id)).events).toEqual([]);
    const { events } = w.run((c) => cmd.planToday(c, t));
    expect(events.map((e) => e.type)).toEqual(['mark.restored']);
    expect(w.attempt((c) => cmd.removeMark(c, 'nope')).ok).toBe(false);
  });

  it('marking a hidden mark restores it; toward on an existing mark is updated', () => {
    const w = new World();
    const g = w.goal();
    const l = w.add(g, 'leading', 'Книга');
    const r = w.add(g, 'repeat', 'Чтение');
    w.run((c) => cmd.planToday(c, r));
    w.run((c) => cmd.removeMark(c, markId(r, w.today)));
    const { events } = w.run((c) => cmd.markDone(c, r, { toward: l, title: 'Вечер' }));
    expect(events.map((e) => e.type)).toEqual([
      'mark.restored',
      'mark.updated',
      'mark.entry.added',
    ]);
    expect(w.snapshot.marks[markId(r, w.today)]).toMatchObject({
      toward: l,
      entries: [{ title: 'Вечер' }],
    });
    expect(w.attempt((c) => cmd.markDone(c, r, { toward: 'nope' }))).toMatchObject({
      error: { code: 'notFound' },
    });
  });

  it('edit entries and keep empty edits silent', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    const entry = entryOf(w.run((c) => cmd.markDone(c, r, { note: 'утро' })).events);
    const id = markId(r, w.today);
    w.run((c) => cmd.editEntry(c, id, entry, { title: 'Пробежка', note: '' }));
    expect(w.snapshot.marks[id]?.entries[0]).toMatchObject({ title: 'Пробежка' });
    expect(w.snapshot.marks[id]?.entries[0]).not.toHaveProperty('note');
    expect(w.run((c) => cmd.editEntry(c, id, entry, { title: 'Пробежка' })).events).toEqual([]);
    expect(w.attempt((c) => cmd.editEntry(c, id, 'nope', {})).ok).toBe(false);
    expect(w.run((c) => cmd.removeEntry(c, id, entry)).events).toHaveLength(1);
    expect(w.run((c) => cmd.removeEntry(c, id, entry)).events).toEqual([]);
    expect(w.attempt((c) => cmd.restoreEntry(c, id, 'nope')).ok).toBe(false);
    expect(w.attempt((c) => cmd.setToward(c, 'nope', null))).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(w.run((c) => cmd.setToward(c, id, null)).events).toEqual([]);
  });

  it('attach and remove photos of an entry', () => {
    const w = new World();
    const r = w.add(w.goal(), 'repeat', 'Бег');
    const entry = entryOf(w.run((c) => cmd.markDone(c, r)).events);
    const id = markId(r, w.today);
    const file = { media_type: 'image/jpeg', size: 1000, sha256: 'ab', extension: '.jpg' };
    const { events } = w.run((c) => cmd.attachPhoto(c, id, entry, file));
    const attachment = w.snapshot.attachments[events[0]!.target];
    expect(attachment).toMatchObject({
      owner: { mark: id, entry },
      file: `attachments/${events[0]!.target}.jpg`,
      media_type: 'image/jpeg',
    });
    expect(w.attempt((c) => cmd.attachPhoto(c, id, 'nope', file)).ok).toBe(false);
    w.run((c) => cmd.removeAttachment(c, attachment!.id));
    expect(w.snapshot.attachments[attachment!.id]?.removed).toBe(true);
    expect(w.run((c) => cmd.removeAttachment(c, attachment!.id)).events).toEqual([]);
    expect(w.attempt((c) => cmd.removeAttachment(c, 'nope')).ok).toBe(false);
  });

  it('create and edit documents; bodies go to texts by hash', () => {
    const w = new World();
    const g = w.goal();
    const result = w.run((c) =>
      cmd.createDoc(c, g, { kind: 'guide', title: 'Как готовлюсь', body: 'Сон до 23:00' }),
    );
    const doc = result.events[0]!.target;
    expect(result.texts).toEqual({ [textHash('Сон до 23:00')]: 'Сон до 23:00' });
    expect(w.snapshot.docs[doc]).toMatchObject({ node: g, kind: 'guide', title: 'Как готовлюсь' });
    expect(w.snapshot.texts[w.snapshot.docs[doc]!.hash]).toBe('Сон до 23:00');
    w.run((c) => cmd.editDoc(c, doc, { title: '', body: 'Новый текст' }));
    expect(w.snapshot.docs[doc]).not.toHaveProperty('title');
    expect(w.snapshot.docs[doc]?.hash).toBe(textHash('Новый текст'));
    w.run((c) => cmd.editDoc(c, doc, { title: 'Снова' }));
    expect(w.snapshot.docs[doc]?.title).toBe('Снова');
    expect(w.run((c) => cmd.editDoc(c, doc, { body: 'Новый текст' })).events).toEqual([]);
    expect(w.attempt((c) => cmd.editDoc(c, 'nope', {})).ok).toBe(false);
    expect(w.attempt((c) => cmd.createDoc(c, 'nope', { kind: 'brief', body: '' })).ok).toBe(false);
    w.run((c) => cmd.createDoc(c, g, { kind: 'brief', body: 'без названия' }));
  });

  it('edit day notes', () => {
    const w = new World();
    w.run((c) => cmd.editDayNote(c, '2026-11-30', 'Хороший день'));
    expect(w.snapshot.days['2026-11-30']?.hash).toBe(textHash('Хороший день'));
    expect(w.snapshot.texts[textHash('Хороший день')]).toBe('Хороший день');
    expect(w.run((c) => cmd.editDayNote(c, '2026-11-30', 'Хороший день')).events).toEqual([]);
    expect(w.attempt((c) => cmd.editDayNote(c, '30.11.2026', 'x'))).toMatchObject({
      error: { code: 'badDate' },
    });
  });
});

describe('closePreview', () => {
  it('reports what close would bring along, without changing anything', async () => {
    const { closePreview } = await import('./state');
    const w = new World();
    const g = w.goal('Книги', 10);
    const folder = w.add(g, 'note', 'Серия');
    const task = w.add(folder, 'task', 'Купить');
    const habit = w.add(folder, 'repeat', 'Читать');
    const result = w.add(folder, 'leading', 'Том 1');
    const done = w.add(folder, 'task', 'Уже сделано');
    w.run((c) => cmd.close(c, done, 'done'));

    const before = w.snapshot;
    const preview = closePreview(w.snapshot, folder);
    expect(preview).toEqual({
      open: [habit, task, result],
      canMoveUp: true,
      openLeading: [result],
    });
    expect(w.snapshot).toBe(before);
    expect(w.node(folder).status).toBe('active');

    // close() reports exactly the preview as its consequences.
    const { consequences } = w.run((c) => cmd.close(c, folder, 'done'));
    expect(consequences).toEqual([
      { kind: 'closedAlong', node: folder, open: preview.open, canMoveUp: preview.canMoveUp },
      { kind: 'leadingNotCounted', node: folder, leading: preview.openLeading },
    ]);
  });

  it('offers no "Move up" for the goal and nothing for an unknown or empty node', async () => {
    const { closePreview } = await import('./state');
    const w = new World();
    const g = w.goal();
    const step = w.add(g, 'task', 'Шаг');
    expect(closePreview(w.snapshot, g)).toEqual({
      open: [step],
      canMoveUp: false,
      openLeading: [],
    });
    expect(closePreview(w.snapshot, step)).toEqual({ open: [], canMoveUp: true, openLeading: [] });
    expect(closePreview(w.snapshot, 'nope')).toEqual({
      open: [],
      canMoveUp: false,
      openLeading: [],
    });
  });
});
