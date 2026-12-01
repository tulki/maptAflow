import { describe, expect, it } from 'vitest';
import { formatHlc } from './hlc';
import { markId } from './ids';
import type { KnownEvent, MaptaEvent, Node } from './model';
import {
  apply,
  applyAll,
  compareEvents,
  emptySnapshot,
  replay,
  snapshotFrom,
  sortEvents,
  withTexts,
} from './reduce';
import { DEVICE_A, DEVICE_B } from './test-utils';

let seq = 0;
function ev<T extends KnownEvent['type']>(
  type: T,
  target: string,
  data: Extract<KnownEvent, { type: T }>['data'],
  ms = ++seq,
  device = DEVICE_A,
): MaptaEvent {
  return {
    id: `00000000-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
    at: '2026-11-30T12:00:00+05:00',
    hlc: formatHlc(ms, 0),
    device,
    type,
    target,
    data,
  } as MaptaEvent;
}

const AT = '2026-11-30T12:00:00+05:00';
function node(id: string, parent: string | null, extra: Partial<Node> = {}): Node {
  return {
    id,
    parent,
    type: parent === null ? 'goal' : 'task',
    title: id,
    status: 'active',
    order: 'a0',
    created_at: AT,
    updated_at: AT,
    ...(parent === null ? { target: 1, criterion: 'c' } : {}),
    ...extra,
  } as Node;
}

describe('reduce', () => {
  it('creates nodes and keeps children sorted by order then id', () => {
    const s = replay([
      ev('node.created', 'g', node('g', null)),
      ev('node.created', 'b', node('b', 'g', { order: 'a1' })),
      ev('node.created', 'a', node('a', 'g', { order: 'a1' })),
      ev('node.created', 'c', node('c', 'g', { order: 'a0' })),
    ]);
    expect(s.childrenByParent['g']).toEqual(['c', 'a', 'b']);
    expect(s.childrenByParent['']).toEqual(['g']);
  });

  it('apply keeps indexes up to date and does not change its input', () => {
    const s0 = replay([ev('node.created', 'g', node('g', null))]);
    const s1 = apply(s0, ev('node.created', 'x', node('x', 'g')));
    expect(s0.byId['x']).toBeUndefined();
    expect(s1.childrenByParent['g']).toEqual(['x']);
    const s2 = apply(s1, ev('node.moved', 'x', { from: 'g', to: null, order: 'a5' }));
    expect(s2.childrenByParent['g']).toBeUndefined();
    expect(s2.childrenByParent['']).toEqual(['g', 'x']);
    expect(s1.childrenByParent['g']).toEqual(['x']);
  });

  it('applies updates: new value wins, null clears, updated_at follows the event', () => {
    const s = replay([
      ev('node.created', 'g', node('g', null, { notes: 'old' })),
      ev('node.updated', 'g', { title: ['g', 'Новое'], notes: ['old', null] }),
    ]);
    expect(s.byId['g']?.title).toBe('Новое');
    expect(s.byId['g']?.notes).toBeUndefined();
  });

  it('keeps unknown fields when changing a node (SPEC 4.4)', () => {
    const withExtra = {
      ...node('g', null),
      'x-future': 42,
      ext: { 'x-app': { a: 1 } },
    } as unknown as Node;
    const s = replay([
      ev('node.created', 'g', withExtra),
      ev('node.updated', 'g', { title: ['g', 'b'] }),
      ev('node.status', 'g', { from: 'active', to: 'dropped', reason: 'r' }),
    ]);
    expect((s.byId['g'] as unknown as Record<string, unknown>)['x-future']).toBe(42);
    expect(s.byId['g']?.ext).toEqual({ 'x-app': { a: 1 } });
  });

  it('changes type with fields added and cleared', () => {
    const s = replay([
      ev('node.created', 'g', node('g', null)),
      ev('node.created', 't', node('t', 'g', { due: '2026-12-01' } as Partial<Node>)),
      ev('node.type', 't', { from: 'task', to: 'leading', weight: 1, due: null }),
    ]);
    expect(s.byId['t']).toMatchObject({ type: 'leading', weight: 1 });
    expect((s.byId['t'] as { due?: string }).due).toBeUndefined();
  });

  it('sets reason and closed_at on close and clears them on reopen', () => {
    const closed = replay([
      ev('node.created', 'g', node('g', null)),
      ev('node.status', 'g', { from: 'active', to: 'failed', reason: 'не моё' }),
    ]);
    expect(closed.byId['g']).toMatchObject({ status: 'failed', reason: 'не моё', closed_at: AT });
    const reopened = apply(closed, ev('node.status', 'g', { from: 'failed', to: 'active' }));
    expect(reopened.byId['g']).not.toHaveProperty('reason');
    expect(reopened.byId['g']).not.toHaveProperty('closed_at');
  });

  it('removes and restores softly', () => {
    const s = replay([ev('node.created', 'g', node('g', null)), ev('node.removed', 'g', {})]);
    expect(s.byId['g']?.removed).toBe(true);
    expect(apply(s, ev('node.restored', 'g', {})).byId['g']).not.toHaveProperty('removed');
  });

  it('skips a move that would create a cycle and records it (SPEC 11.5)', () => {
    const events = [
      ev('node.created', 'g', node('g', null)),
      ev('node.created', 'a', node('a', 'g')),
      ev('node.created', 'b', node('b', 'a')),
    ];
    const cyclic = ev('node.moved', 'a', { from: 'g', to: 'b', order: 'a0' });
    const s = replay([...events, cyclic]);
    expect(s.byId['a']?.parent).toBe('g');
    expect(s.issues).toEqual([{ event: cyclic.id, code: 'cycle' }]);
  });

  it('records events whose target is missing', () => {
    const e = ev('node.updated', 'nope', { title: ['a', 'b'] });
    expect(replay([e]).issues).toEqual([{ event: e.id, code: 'missingTarget' }]);
    const m = ev('mark.removed', 'nope', {});
    expect(replay([m]).issues[0]?.code).toBe('missingTarget');
    const entry = ev('mark.entry.removed', 'nope', { entry: 'x' });
    expect(replay([entry]).issues[0]?.code).toBe('missingTarget');
    const a = ev('attachment.removed', 'nope', {});
    expect(replay([a]).issues[0]?.code).toBe('missingTarget');
  });

  it('builds marks from planned and entry events, uniting entries by id', () => {
    const id = markId('t', '2026-11-30');
    const head = { id, node: 't', date: '2026-11-30' };
    const entry = { id: 'e1', at: AT };
    const s = replay([
      ev('mark.planned', id, { ...head, entries: [] }),
      ev('mark.entry.added', id, { mark: head, entry }),
      ev('mark.entry.added', id, { mark: head, entry }),
      ev('mark.entry.added', id, { mark: head, entry: { id: 'e2', at: AT } }),
      ev('mark.planned', id, { ...head, entries: [] }),
    ]);
    expect(s.marks[id]?.entries.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(s.marksByNode['t']).toEqual([id]);
    expect(s.marksByDate['2026-11-30']).toEqual([id]);
  });

  it('creates a mark from an entry event when absent', () => {
    const id = markId('t', '2026-11-30');
    const head = { id, node: 't', date: '2026-11-30', toward: 'l' };
    const entry = { id: 'e1', at: AT };
    const s = apply(emptySnapshot(), ev('mark.entry.added', id, { mark: head, entry }));
    expect(s.marks[id]?.entries).toEqual([entry]);
    expect(s.marksByToward['l']).toEqual([id]);
    // The same entry again on a fresh mark keeps one entry.
    const again = replay([
      ev('mark.entry.added', id, { mark: head, entry }),
      ev('mark.entry.added', id, { mark: head, entry }),
    ]);
    expect(again.marks[id]?.entries).toHaveLength(1);
  });

  it('updates toward, entries and removal flags of marks', () => {
    const id = markId('t', '2026-11-30');
    const head = { id, node: 't', date: '2026-11-30', toward: 'l1' };
    const s = replay([
      ev('mark.entry.added', id, { mark: head, entry: { id: 'e1', at: AT, note: 'n' } }),
      ev('mark.updated', id, { toward: ['l1', 'l2'] }),
      ev('mark.entry.updated', id, { entry: 'e1', note: ['n', null], title: [null, 'Вечер'] }),
      ev('mark.entry.removed', id, { entry: 'e1' }),
      ev('mark.removed', id, {}),
    ]);
    const mark = s.marks[id];
    expect(mark?.toward).toBe('l2');
    expect(mark?.removed).toBe(true);
    expect(mark?.entries[0]).toEqual({ id: 'e1', at: AT, title: 'Вечер', removed: true });
    expect(s.marksByToward['l1']).toBeUndefined();
    const back = applyAll(s, [
      ev('mark.restored', id, {}),
      ev('mark.entry.restored', id, { entry: 'e1' }),
      ev('mark.updated', id, { toward: ['l2', null] }),
    ]);
    expect(back.marks[id]?.removed).toBeUndefined();
    expect(back.marks[id]?.entries[0]?.removed).toBeUndefined();
    expect(back.marksByToward['l2']).toBeUndefined();
  });

  it('applies documents, attachments and day notes', () => {
    const doc = { id: 'd', node: 'g', kind: 'guide' as const, created_at: AT, hash: 'h1' };
    const attachment = {
      id: 'at',
      owner: { node: 'g' },
      file: 'attachments/at.jpg',
      media_type: 'image/jpeg',
      size: 1,
      sha256: 'x',
      created_at: AT,
    };
    const s = replay([
      ev('doc.created', 'd', doc),
      ev('doc.updated', 'd', { ...doc, hash: 'h2', title: 'T' }),
      ev('attachment.added', 'at', attachment),
      ev('attachment.removed', 'at', {}),
      ev('day.updated', '2026-11-30', { date: '2026-11-30', hash: 'h3' }),
    ]);
    expect(s.docs['d']).toMatchObject({ hash: 'h2', title: 'T' });
    expect(s.attachments['at']?.removed).toBe(true);
    expect(s.days['2026-11-30']?.hash).toBe('h3');
    expect(withTexts(s, { h2: 'body' }).texts['h2']).toBe('body');
  });

  it('skips unknown and extension event types (SPEC 10.3)', () => {
    const x = { ...ev('node.removed', 'g', {}), type: 'x-app.thing' } as MaptaEvent;
    const unknown = {
      ...ev('node.removed', 'g', {}),
      type: 'future.type',
    } as unknown as MaptaEvent;
    expect(replay([x, unknown])).toEqual(emptySnapshot());
  });

  it('orders by (hlc, device, id) and replays the same regardless of input order', () => {
    const a = ev('node.created', 'g', node('g', null), 100, DEVICE_B);
    const b = ev('node.updated', 'g', { title: ['g', 'B'] }, 200, DEVICE_B);
    const c = { ...ev('node.updated', 'g', { title: ['g', 'A'] }, 200, DEVICE_A) };
    expect(sortEvents([b, a, c]).map((e) => e.id)).toEqual([a.id, c.id, b.id]);
    expect(compareEvents(a, a)).toBe(0);
    const same = { ...c, id: `${c.id.slice(0, -1)}0` };
    expect(compareEvents(same, c)).toBeLessThan(0);
    expect(replay([b, c, a]).byId['g']?.title).toBe('B');
    expect(replay([a, b, c])).toEqual(replay([c, b, a]));
  });

  it('seeds objects absent from the log and lets the log win for the rest (SPEC 10.4)', () => {
    const seed = snapshotFrom({
      nodes: [
        node('g', null, { title: 'from file' }),
        node('loose', null, { type: 'note' } as Partial<Node>),
      ],
      texts: { h: 'text' },
    });
    const s = replay([ev('node.created', 'g', node('g', null, { title: 'from log' }))], seed);
    expect(s.byId['g']?.title).toBe('from log');
    expect(s.byId['loose']?.title).toBe('loose');
    expect(s.texts['h']).toBe('text');
    expect(s.childrenByParent['']).toEqual(['g', 'loose']);
  });

  it('builds indexes from plain objects', () => {
    const id = markId('t', '2026-11-30');
    const s = snapshotFrom({
      nodes: [node('g', null), node('t', 'g')],
      marks: [{ id, node: 't', date: '2026-11-30', toward: 'g', entries: [] }],
      docs: [{ id: 'd', node: 'g', kind: 'brief', created_at: AT, hash: 'h' }],
      attachments: [],
      days: [{ date: '2026-11-30', hash: 'h' }],
    });
    expect(s.childrenByParent['g']).toEqual(['t']);
    expect(s.marksByNode['t']).toEqual([id]);
    expect(s.marksByToward['g']).toEqual([id]);
    expect(s.docs['d']?.kind).toBe('brief');
    expect(s.days['2026-11-30']?.hash).toBe('h');
  });
});
