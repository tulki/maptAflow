import { describe, expect, it } from 'vitest';
import * as cmd from '../core/commands';
import { markId } from '../core/ids';
import { visibleEntries } from '../core/state';
import { World } from '../core/test-utils';
import { runUndo, undoSteps, type UndoCommands } from './undo';

/** Undo commands that run against the world. */
function commandsOf(w: World): UndoCommands {
  const run = (f: Parameters<World['run']>[0]) => Promise.resolve(w.run(f));
  return {
    removeEntry: (m, e) => run((c) => cmd.removeEntry(c, m, e)),
    removeMark: (m) => run((c) => cmd.removeMark(c, m)),
    restoreEntry: (m, e) => run((c) => cmd.restoreEntry(c, m, e)),
    restoreMark: (m) => run((c) => cmd.restoreMark(c, m)),
    reopen: (n) => run((c) => cmd.reopen(c, n)),
    remove: (n) => run((c) => cmd.remove(c, n)),
    move: (n, p) => run((c) => cmd.move(c, n, p)),
    setToward: (m, t) => run((c) => cmd.setToward(c, m, t)),
  };
}

describe('undo', () => {
  it('takes back a tick from the list: entry, new mark, status', async () => {
    const w = new World();
    const step = w.add(w.goal(), 'task', 'Шаг');
    const before = w.snapshot;
    const { events } = w.run((c) => cmd.markDone(c, step, { fromTodo: true }));
    const steps = undoSteps(before, events);
    expect(steps.map((s) => s.kind)).toEqual(['reopen', 'removeEntry', 'removeMark']);
    await runUndo(commandsOf(w), steps);
    expect(w.node(step).status).toBe('active');
    expect(w.snapshot.marks[markId(step, w.today)]?.removed).toBe(true);
  });

  it('keeps a planned mark when only the entry was new', async () => {
    const w = new World();
    const habit = w.add(w.goal(), 'repeat', 'Привычка');
    w.run((c) => cmd.planToday(c, habit));
    const before = w.snapshot;
    const { events } = w.run((c) => cmd.markDone(c, habit, { fromTodo: true }));
    await runUndo(commandsOf(w), undoSteps(before, events));
    const mark = w.snapshot.marks[markId(habit, w.today)]!;
    expect(mark.removed).toBeFalsy();
    expect(visibleEntries(mark)).toEqual([]);
  });

  it('hides a mark that was restored by the tick', async () => {
    const w = new World();
    const habit = w.add(w.goal(), 'repeat', 'Привычка');
    w.run((c) => cmd.planToday(c, habit));
    w.run((c) => cmd.removeMark(c, markId(habit, w.today)));
    const before = w.snapshot;
    const { events } = w.run((c) => cmd.markDone(c, habit, {}));
    await runUndo(commandsOf(w), undoSteps(before, events));
    expect(w.snapshot.marks[markId(habit, w.today)]?.removed).toBe(true);
  });

  it('takes back planning and a new step', async () => {
    const w = new World();
    const goal = w.goal();
    const before = w.snapshot;
    const created = w.run((c) => cmd.createNode(c, { parent: goal, type: 'task', title: 'Новый' }));
    const id = created.events[0]!.target;
    const planned = w.run((c) => cmd.planToday(c, id));
    const steps = undoSteps(before, [...created.events, ...planned.events]);
    expect(steps).toEqual([
      { kind: 'remove', node: id },
      { kind: 'removeMark', mark: markId(id, w.today) },
    ]);
    await runUndo(commandsOf(w), steps);
    expect(w.node(id).removed).toBe(true);
  });

  it('takes back a close with lifted children and the toward change', async () => {
    const w = new World();
    const goal = w.goal();
    const folder = w.add(goal, 'note', 'Папка');
    const book = w.add(folder, 'task', 'Улисс');
    const habit = w.add(book, 'repeat', 'Читать');
    const other = w.add(goal, 'leading', 'Другое');
    const before = w.snapshot;
    const moved = w.run((c) => cmd.move(c, habit, folder));
    const closed = w.run((c) => cmd.close(c, book, 'failed', 'не моё'));
    const marked = w.run((c) => cmd.markDone(c, habit, { toward: other }));
    const later = w.snapshot;
    const toward = w.run((c) => cmd.setToward(c, markId(habit, w.today), null));
    await runUndo(commandsOf(w), undoSteps(later, toward.events));
    expect(w.snapshot.marks[markId(habit, w.today)]?.toward).toBe(other);
    await runUndo(
      commandsOf(w),
      undoSteps(before, [...moved.events, ...closed.events, ...marked.events]),
    );
    expect(w.node(book).status).toBe('active');
    expect(w.node(habit).parent).toBe(book);
  });

  it('ignores events it does not take back', () => {
    const w = new World();
    const goal = w.goal();
    const { events } = w.run((c) => cmd.rename(c, goal, 'Новое имя'));
    expect(undoSteps(w.snapshot, events)).toEqual([]);
  });

  it('takes back «−1»: the entry and its mark come back', async () => {
    const w = new World();
    const step = w.add(w.goal(), 'task', 'Шаг');
    w.run((c) => cmd.markDone(c, step, {}));
    const mark = markId(step, w.today);
    const entry = w.snapshot.marks[mark]!.entries[0]!.id;
    const before = w.snapshot;
    const { events } = w.run((c) => cmd.takeBack(c, mark, entry));
    expect(w.snapshot.marks[mark]!.removed).toBe(true);
    await runUndo(commandsOf(w), undoSteps(before, events));
    expect(w.snapshot.marks[mark]!.removed).toBeFalsy();
    expect(visibleEntries(w.snapshot.marks[mark]!)).toHaveLength(1);
  });
});
