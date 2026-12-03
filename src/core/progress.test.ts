import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId } from './ids';
import type { Id, Snapshot } from './model';
import { countedEntries, occurrences, progress, progressHistory } from './progress';
import { replay, snapshotFrom } from './reduce';
import { World } from './test-utils';
import { children } from './tree';

/** The counter as it was before results counted their marks: done results × weight. */
function oldProgress(snapshot: Snapshot, goalId: Id): number {
  let sum = 0;
  const visit = (id: Id) => {
    for (const child of children(snapshot, id)) {
      if (child.removed) continue;
      if (child.type === 'leading') {
        if (child.status === 'done') sum += child.weight ?? 1;
      } else visit(child.id);
    }
  };
  visit(goalId);
  return sum;
}

describe('the counter: a mark on a result means it happened', () => {
  it('counts every approach on a result, times its weight', () => {
    const w = new World();
    const g = w.goal('10 забегов', 10);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, {}));
    w.run((c) => cmd.markDone(c, run, {}));
    w.run((c) => cmd.markDone(c, run, { date: '2026-11-28' }));
    expect(progress(w.snapshot, g)).toBe(3);
    w.run((c) => cmd.setWeight(c, run, 2));
    expect(progress(w.snapshot, g)).toBe(6);
  });

  it('counts a result closed «Готово» without marks once, as before', () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const book = w.add(g, 'leading', 'Война и мир');
    w.run((c) => cmd.setWeight(c, book, 3));
    w.run((c) => cmd.close(c, book, 'done'));
    expect(progress(w.snapshot, g)).toBe(3);
    expect(progress(w.snapshot, g)).toBe(oldProgress(w.snapshot, g));
  });

  it('«Готово» after marks adds nothing: its own entry (T4) is not an approach', () => {
    const w = new World();
    const g = w.goal('Турниры', 10);
    const t = w.add(g, 'leading', 'Турнир');
    w.run((c) => cmd.markDone(c, t, {}));
    w.run((c) => cmd.markDone(c, t, {}));
    w.run((c) => cmd.close(c, t, 'done'));
    expect(progress(w.snapshot, g)).toBe(2);
    expect(countedEntries(w.snapshot, w.node(t) as never)).toHaveLength(2);
  });

  it('keeps what was counted when the result is closed «Не вышло» or reopened', () => {
    const w = new World();
    const g = w.goal('Зал', 50);
    const gym = w.add(g, 'leading', 'Поход в зал');
    w.run((c) => cmd.markDone(c, gym, {}));
    w.run((c) => cmd.markDone(c, gym, {}));
    w.run((c) => cmd.close(c, gym, 'failed', 'травма'));
    expect(progress(w.snapshot, g)).toBe(2);
    const once = w.add(g, 'leading', 'Полумарафон');
    w.run((c) => cmd.close(c, once, 'done'));
    w.run((c) => cmd.reopen(c, once));
    // «Открыть снова» = it may happen again; the time it happened stays.
    expect(progress(w.snapshot, g)).toBe(3);
  });

  it('does not count a result inside a result, nor a removed one', () => {
    const w = new World();
    const g = w.goal('Сезон', 10);
    const outer = w.add(g, 'leading', 'Сезон');
    const inner = w.add(outer, 'task', 'Матч');
    w.run((c) => cmd.markDone(c, inner, {}));
    expect(progress(w.snapshot, g)).toBe(0);
    w.run((c) => cmd.markDone(c, outer, {}));
    expect(progress(w.snapshot, g)).toBe(1);
    const gone = w.add(g, 'leading', 'Удалённый');
    w.run((c) => cmd.markDone(c, gone, {}));
    w.run((c) => cmd.remove(c, gone));
    expect(progress(w.snapshot, g)).toBe(1);
  });

  it('a line written into a counted mark changes nothing; a new approach only by marking', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const run = w.add(g, 'leading', 'Забег');
    const { events } = w.run((c) => cmd.markDone(c, run, {}));
    const entry = (events.find((e) => e.type === 'mark.entry.added')!.data as { entry: { id: Id } })
      .entry.id;
    w.run((c) => cmd.editEntry(c, markId(run, w.today), entry, { note: 'тяжело, но добежал' }));
    expect(progress(w.snapshot, g)).toBe(1);
    w.run((c) => cmd.removeEntry(c, markId(run, w.today), entry));
    expect(progress(w.snapshot, g)).toBe(0);
  });

  it('a пункт made a result counts only approaches after it (14 days → +0, then +1)', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const train = w.add(g, 'task', 'Тренировки');
    for (let day = 1; day <= 14; day += 1) {
      const date = `2026-11-${String(day).padStart(2, '0')}`;
      w.run((c) => cmd.markDone(c, train, { date, note: `день ${day}` }));
    }
    expect(progress(w.snapshot, g)).toBe(0);
    w.advance(1);
    w.run((c) => cmd.setType(c, train, 'leading'));
    expect(progress(w.snapshot, g)).toBe(0);
    w.advance(1);
    w.run((c) => cmd.markDone(c, train, {}));
    expect(progress(w.snapshot, g)).toBe(1);
    // Back to a пункт and a result again: what counted as a result is back.
    w.advance(1);
    w.run((c) => cmd.setType(c, train, 'task'));
    w.advance(1);
    w.run((c) => cmd.setType(c, train, 'leading'));
    expect(progress(w.snapshot, g)).toBe(1);
  });

  it('counts an approach by what the node was when it was made (result → пункт → result)', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, {}));
    w.advance(1);
    w.run((c) => cmd.markDone(c, run, {}));
    expect(progress(w.snapshot, g)).toBe(2);
    w.advance(1);
    w.run((c) => cmd.setType(c, run, 'task'));
    expect(progress(w.snapshot, g)).toBe(0);
    w.advance(1);
    // Made while a пункт: effort, never counted.
    w.run((c) => cmd.markDone(c, run, {}));
    w.advance(1);
    w.run((c) => cmd.setType(c, run, 'leading'));
    expect(progress(w.snapshot, g)).toBe(2);
    expect(occurrences(w.snapshot, w.snapshot.byId[run]!)).toBe(2);
    // The same from the log alone.
    expect(progress(replay(w.events), g)).toBe(2);
    w.advance(1);
    w.run((c) => cmd.markDone(c, run, {}));
    expect(progress(w.snapshot, g)).toBe(3);
  });

  it('knows the moment of the change from the log, however the snapshot is built', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const train = w.add(g, 'task', 'Тренировки');
    w.run((c) => cmd.markDone(c, train, { date: '2026-11-01' }));
    w.advance(1);
    w.run((c) => cmd.setType(c, train, 'leading'));
    w.advance(1);
    w.run((c) => cmd.markDone(c, train, {}));
    // Replayed from the log (a file, a copy) and rebuilt from stored rows (IndexedDB).
    expect(progress(replay(w.events), g)).toBe(1);
    const rows = snapshotFrom({
      nodes: Object.values(w.snapshot.byId),
      marks: Object.values(w.snapshot.marks),
      events: w.events,
    });
    expect(progress(rows, g)).toBe(1);
  });

  it('shows marks in the history of the counter', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, {}));
    w.run((c) => cmd.markDone(c, run, {}));
    expect(progressHistory(w.events, g).map((p) => [p.before, p.after, p.cause])).toEqual([
      [0, 1, run],
      [1, 2, run],
    ]);
  });
});
