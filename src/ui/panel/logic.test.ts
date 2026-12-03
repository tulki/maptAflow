import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import {
  closeActions,
  countsToggle,
  kindOptions,
  longNotesOf,
  notesValue,
  stepWeight,
} from './logic';

describe('panel', () => {
  it('offers «Пункт / Результат» with reasons for the unavailable one', () => {
    const w = new World();
    const goal = w.goal();
    const war = w.add(goal, 'leading', 'Война и мир');
    const tom = w.add(war, 'task', 'Том 1');
    const habit = w.add(goal, 'repeat', 'Бег');
    expect(kindOptions(w.snapshot, war).map((o) => [o.label, o.selected, o.reason])).toEqual([
      ['Пункт', false, undefined],
      ['Результат', true, undefined],
    ]);
    expect(kindOptions(w.snapshot, tom).find((o) => o.kind === 'result')?.reason).toBeTruthy();
    // An old habit is a пункт.
    expect(kindOptions(w.snapshot, habit).map((o) => o.selected)).toEqual([true, false]);
    expect(kindOptions(w.snapshot, goal)).toEqual([]);
  });

  it('keeps the weight at 1 or more', () => {
    expect(stepWeight(undefined, -1)).toBe(1);
    expect(stepWeight(2, 1)).toBe(3);
  });

  it('closes results and goals, never a пункт', () => {
    const w = new World();
    const goal = w.goal('Цель', 2);
    const result = w.add(goal, 'leading', 'Турнир');
    const item = w.add(goal, 'task', 'Тренировка');
    expect(closeActions(w.snapshot, item)).toEqual({ kind: 'none' });
    expect(closeActions(w.snapshot, result)).toEqual({ kind: 'result' });
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: true });
    w.run((c) => cmd.setWeight(c, result, 2));
    w.run((c) => cmd.close(c, result, 'done'));
    // An old «Готово» is simply counted: nothing to close or reopen.
    expect(closeActions(w.snapshot, result)).toEqual({ kind: 'none' });
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: false });
    // Old closed steps stay neutral.
    w.run((c) => cmd.close(c, item, 'done'));
    expect(closeActions(w.snapshot, item)).toEqual({ kind: 'none' });
  });

  it('offers «Не вышло» on an open result and «Открыть снова» on a failed one', () => {
    const w = new World();
    const goal = w.goal('Цель', 2);
    const result = w.add(goal, 'leading', 'Турнир');
    w.run((c) => cmd.close(c, result, 'failed', 'травма'));
    expect(closeActions(w.snapshot, result)).toEqual({ kind: 'reopen' });
  });

  it('has one checkbox «Засчитывается в цель» only in a goal with a counter', () => {
    const w = new World();
    const counted = w.goal('Забеги', 10);
    const run = w.add(counted, 'leading', 'Забег');
    const train = w.add(run, 'task', 'Тренировка');
    const habit = w.add(counted, 'repeat', 'Бег');
    expect(countsToggle(w.snapshot, run)).toEqual({ checked: true });
    expect(countsToggle(w.snapshot, habit)).toEqual({ checked: false });
    // Inside a result a пункт cannot count: the box is off with the reason.
    expect(countsToggle(w.snapshot, train)?.checked).toBe(false);
    expect(countsToggle(w.snapshot, train)?.reason).toBeTruthy();
    expect(countsToggle(w.snapshot, counted)).toBeUndefined();
    const plain = w.goal('Найти работу', 1);
    const offer = w.add(plain, 'leading', 'Оффер');
    expect(countsToggle(w.snapshot, offer)).toBeUndefined();
    expect(kindOptions(w.snapshot, offer)).toHaveLength(2);
  });

  it('lets a goal without results pass at any time', () => {
    const w = new World();
    const goal = w.goal();
    w.add(goal, 'task', 'Подать документы');
    expect(closeActions(w.snapshot, goal)).toEqual({ kind: 'goal', blocked: false });
  });
});

describe('«Заметки» in the panel', () => {
  it('shows the short note first, else how many long ones, else «нет»', () => {
    expect(notesValue({ notes: 'Пульс до 150.\nвторая строка' }, 2)).toBe('Пульс до 150.');
    expect(notesValue({}, 2)).toBe('2 длинные заметки');
    expect(notesValue({ notes: '  ' }, 1)).toBe('1 длинная заметка');
    expect(notesValue({}, 0)).toBe('нет');
  });

  it('lists every document of the node as a long note, oldest first, kind kept', () => {
    const w = new World();
    const g = w.goal('Марафон');
    const step = w.add(g, 'task', 'Подготовка');
    w.run((c) => cmd.createDoc(c, step, { kind: 'brief', title: 'Бриф', body: 'старый' }));
    w.advance(1);
    w.run((c) => cmd.createDoc(c, step, { kind: 'reference', title: 'План', body: 'новый' }));
    w.run((c) => cmd.createDoc(c, g, { kind: 'guide', title: 'Чужой', body: '' }));
    const long = longNotesOf(w.snapshot.docs, step);
    expect(long.map((d) => [d.title, d.kind])).toEqual([
      ['Бриф', 'brief'],
      ['План', 'reference'],
    ]);
    // Editing a long note never touches its kind.
    w.run((c) => cmd.editDoc(c, long[0]!.id, { body: 'правка' }));
    expect(w.snapshot.docs[long[0]!.id]?.kind).toBe('brief');
  });
});
