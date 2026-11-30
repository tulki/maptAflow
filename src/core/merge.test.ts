import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId } from './ids';
import { merge } from './merge';
import type { MaptaEvent, NodeFields } from './model';
import { replay } from './reduce';
import { DEVICE_B, World } from './test-utils';

function pair() {
  const a = new World();
  const g = a.goal();
  const r = a.add(g, 'repeat', 'Бег');
  const t = a.add(g, 'task', 'Шаг');
  a.run((c) => cmd.markDone(c, r));
  const b = new World(DEVICE_B);
  b.adopt(a.events);
  return { a, b, g, r, t };
}

const entryOf = (w: World, mark: string) => w.snapshot.marks[mark]!.entries[0]!.id;

describe('merge (SPEC 11)', () => {
  it('deduplicates by id and counts what the other copy added', () => {
    const { a, b, t } = pair();
    b.run((c) => cmd.rename(c, t, 'Новое'));
    const result = merge(a.events, b.events);
    expect(result.events).toHaveLength(a.events.length + 1);
    expect(result).toMatchObject({ added: 1, conflicts: 0, removedWithNewContent: [] });
    expect(merge(a.events, a.events)).toMatchObject({ added: 0, conflicts: 0 });
  });

  it('counts conflicts per field, for nodes, marks, entries, documents and days', () => {
    const { a, b, g, r, t } = pair();
    const mark = markId(r, a.today);
    const entry = entryOf(a, mark);
    const doc = a.run((c) => cmd.createDoc(c, g, { kind: 'guide', body: 'v1' })).events[0]!.target;
    b.adopt(a.events);
    for (const [w, n] of [
      [a, 'A'],
      [b, 'B'],
    ] as const) {
      w.advance(1);
      w.run((c) => cmd.move(c, t, g));
      w.run((c) => cmd.setType(c, t, 'note'));
      w.run((c) => cmd.close(c, t, 'dropped', n));
      w.run((c) => cmd.setToward(c, mark, t));
      w.run((c) => cmd.editEntry(c, mark, entry, { note: n }));
      w.run((c) => cmd.editDoc(c, doc, { body: n }));
      w.run((c) => cmd.editDayNote(c, '2026-11-30', n));
      w.run((c) => cmd.editNotes(c, t, n));
    }
    const result = merge(a.events, b.events);
    expect(result.conflicts).toBe(8);
    const s = replay(result.events);
    expect(s.byId[t]?.notes).toBe((s.byId[t] as NodeFields).reason);
  });

  it('offers to restore objects removed on one side and changed on the other', () => {
    const { a, b, r, t } = pair();
    const mark = markId(r, a.today);
    a.run((c) => cmd.removeMark(c, mark));
    b.run((c) => cmd.markDone(c, r, { note: 'ещё раз' }));
    b.run((c) => cmd.remove(c, t));
    a.run((c) => cmd.rename(c, t, 'Правка'));
    const result = merge(a.events, b.events);
    expect(result.removedWithNewContent.sort()).toEqual([mark, t].sort());
  });

  it('does not offer what was restored or only removed', () => {
    const { a, b, t } = pair();
    a.run((c) => cmd.remove(c, t));
    a.run((c) => cmd.restore(c, t));
    b.run((c) => cmd.rename(c, t, 'Правка'));
    expect(merge(a.events, b.events).removedWithNewContent).toEqual([]);
    const only = pair();
    only.a.run((c) => cmd.remove(c, only.t));
    only.b.run((c) => cmd.remove(c, only.t));
    expect(merge(only.a.events, only.b.events).removedWithNewContent).toEqual([]);
  });

  it('keeps unknown event types in the merged log', () => {
    const { a, b } = pair();
    const x = {
      ...a.events[0]!,
      id: 'ffffffff-0000-7000-8000-000000000000',
      type: 'x-app.ping',
    } as MaptaEvent;
    const result = merge(a.events, [...b.events, x]);
    expect(result.events).toContainEqual(x);
  });
});
