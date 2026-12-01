import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { markId } from '../../core/ids';
import { todoFor, type TodoItem } from '../../core/todo';
import { World } from '../../core/test-utils';
import { checkState, photoOf, rowCaption, tapAction, towardOptions, untickSteps } from './logic';

function itemOf(w: World, id: string): TodoItem {
  const item = todoFor(w.snapshot, w.today)
    .flatMap((g) => g.items)
    .find((i) => i.node === id);
  if (!item) throw new Error('not in today');
  return item;
}

describe('circle states and taps', () => {
  it('a step: tick, then the second tap unticks', () => {
    const w = new World();
    const goal = w.goal('Марафон');
    const step = w.add(goal, 'task', 'Купить кроссовки');
    w.run((c) => cmd.planToday(c, step));
    expect(checkState(w.snapshot, itemOf(w, step))).toBe('open');
    expect(tapAction(w.snapshot, itemOf(w, step))).toBe('tick');

    w.run((c) => cmd.markDone(c, step, { fromTodo: true }));
    const done = itemOf(w, step);
    expect(checkState(w.snapshot, done)).toBe('done');
    expect(tapAction(w.snapshot, done)).toBe('untick');

    const steps = untickSteps(w.snapshot, done);
    expect(steps).toEqual([
      { kind: 'removeEntry', mark: markId(step, w.today), entry: done.entries[0]!.id },
      { kind: 'reopen', node: step },
    ]);
    w.run((c) => cmd.removeEntry(c, markId(step, w.today), done.entries[0]!.id));
    w.run((c) => cmd.reopen(c, step));
    expect(checkState(w.snapshot, itemOf(w, step))).toBe('open');
  });

  it('a habit or result marks the day once; a second tap does nothing', () => {
    const w = new World();
    const goal = w.goal('Книги', 100);
    const habit = w.add(goal, 'repeat', '10 страниц');
    const result = w.add(goal, 'leading', 'Война и мир');
    w.run((c) => cmd.setRepeat(c, habit, 'FREQ=DAILY'));
    w.run((c) => cmd.planToday(c, result));
    w.run((c) => cmd.markDone(c, habit, { fromTodo: true }));
    w.run((c) => cmd.markDone(c, result, { fromTodo: true }));
    for (const id of [habit, result]) {
      expect(checkState(w.snapshot, itemOf(w, id))).toBe('marked');
      expect(tapAction(w.snapshot, itemOf(w, id))).toBe('none');
    }
    expect(w.node(result).status).toBe('active');
  });

  it('a folder has no circle', () => {
    const w = new World();
    const goal = w.goal();
    const folder = w.add(goal, 'note', 'Подготовка');
    w.run((c) => cmd.planToday(c, folder));
    expect(checkState(w.snapshot, itemOf(w, folder))).toBe('none');
    expect(tapAction(w.snapshot, itemOf(w, folder))).toBe('none');
    expect(rowCaption(w.snapshot, itemOf(w, folder), w.today)).toEqual({ text: 'Папка' });
  });
});

describe('row caption', () => {
  it('a done step shows the time', () => {
    const w = new World();
    const step = w.add(w.goal(), 'task', 'Том 2');
    w.run((c) => cmd.markDone(c, step, { fromTodo: true }));
    expect(rowCaption(w.snapshot, itemOf(w, step), w.today)).toEqual({ text: 'Сделано в 12:00' });
  });

  it('an open step shows its due date or its notes', () => {
    const w = new World();
    const goal = w.goal();
    const late = w.add(goal, 'task', 'Поздно');
    const now = w.add(goal, 'task', 'Сейчас');
    const noted = w.add(goal, 'task', 'С заметкой');
    w.run((c) => cmd.setDue(c, late, '2026-11-28'));
    w.run((c) => cmd.setDue(c, now, w.today));
    w.run((c) => cmd.editNotes(c, noted, 'Добавлено с телефона\nвторая строка'));
    w.run((c) => cmd.planToday(c, noted));
    expect(rowCaption(w.snapshot, itemOf(w, late), w.today).text).toBe('срок был 28 ноя');
    expect(rowCaption(w.snapshot, itemOf(w, now), w.today).text).toBe('срок сегодня');
    expect(rowCaption(w.snapshot, itemOf(w, noted), w.today).text).toBe('Добавлено с телефона');
  });

  it('a habit shows what it served, else the note, else the time', () => {
    const w = new World();
    const goal = w.goal('Книги', 100);
    const book = w.add(goal, 'leading', 'Война и мир');
    const habit = w.add(goal, 'repeat', '10 страниц');
    w.run((c) => cmd.setRepeat(c, habit, 'FREQ=DAILY'));
    expect(rowCaption(w.snapshot, itemOf(w, habit), w.today)).toEqual({
      icon: 'repeat',
      text: 'Привычка',
    });
    w.run((c) => cmd.markDone(c, habit, {}));
    expect(rowCaption(w.snapshot, itemOf(w, habit), w.today).text).toBe('Привычка · в 12:00');
    w.run((c) =>
      cmd.editEntry(c, markId(habit, w.today), itemOf(w, habit).entries[0]!.id, {
        note: 'в наушниках',
      }),
    );
    expect(rowCaption(w.snapshot, itemOf(w, habit), w.today).text).toBe('Привычка · в наушниках');
    w.run((c) => cmd.setToward(c, markId(habit, w.today), book));
    expect(rowCaption(w.snapshot, itemOf(w, habit), w.today).text).toBe('Привычка · → Война и мир');
  });
});

describe('"на что работало"', () => {
  it('offers the same tree without the goal, the node itself and hidden ones', () => {
    const w = new World();
    const goal = w.goal();
    const a = w.add(goal, 'task', 'A');
    const b = w.add(goal, 'leading', 'B');
    const hidden = w.add(goal, 'task', 'C');
    w.run((c) => cmd.remove(c, hidden));
    w.add(w.goal('Другая'), 'task', 'D');
    expect(towardOptions(w.snapshot, a).map((n) => n.id)).toEqual([b]);
  });
});

describe('photo of a row', () => {
  it("gives the first photo of the day's entries, none for other files or hidden ones", () => {
    const w = new World();
    const goal = w.goal();
    const habit = w.add(goal, 'repeat', 'Чтение');
    w.run((c) => cmd.markDone(c, habit, {}));
    const item = itemOf(w, habit);
    expect(photoOf(w.snapshot, item)).toBeUndefined();
    const mark = item.mark as string;
    const entry = item.entries[0]!.id;
    const file = { size: 10, sha256: 'ab', extension: 'pdf', media_type: 'application/pdf' };
    w.run((c) => cmd.attachPhoto(c, mark, entry, file));
    expect(photoOf(w.snapshot, itemOf(w, habit))).toBeUndefined();
    const photo = w.run((c) =>
      cmd.attachPhoto(c, mark, entry, { ...file, extension: 'jpg', media_type: 'image/jpeg' }),
    ).events[0]!.target;
    expect(photoOf(w.snapshot, itemOf(w, habit))).toBe(photo);
    w.run((c) => cmd.removeAttachment(c, photo));
    expect(photoOf(w.snapshot, itemOf(w, habit))).toBeUndefined();
  });
});
