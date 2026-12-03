import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { faceOf, glyphOf, glyphWords, hasCounter, isCounted, kindOf, metaOf } from './look';

function tree(target = 100) {
  const w = new World();
  const goal = w.goal('100 книг', target);
  const book = w.add(goal, 'leading', 'Записки из подполья');
  const part = w.add(book, 'task', 'Часть I');
  const habit = w.add(goal, 'repeat', 'Чтение 30 минут');
  const folder = w.add(goal, 'note', 'Клуб');
  const late = w.add(goal, 'leading', 'Улисс');
  const dropped = w.add(goal, 'leading', 'Одиссея');
  w.run((c) => cmd.setWeight(c, book, 3));
  w.run((c) => cmd.close(c, part, 'done'));
  w.run((c) => cmd.close(c, late, 'failed', 'вырубался после пар'));
  w.run((c) => cmd.close(c, dropped, 'dropped', 'не сейчас'));
  return { w, goal, book, part, habit, folder, late, dropped };
}

describe('node look', () => {
  it('has two kinds below a goal: old steps, habits and folders are пункты', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(kindOf(s.byId[t.goal]!)).toBe('goal');
    expect(kindOf(s.byId[t.book]!)).toBe('result');
    for (const id of [t.part, t.habit, t.folder]) expect(kindOf(s.byId[id]!)).toBe('item');
    expect(faceOf(s.byId[t.book]!)).toBe('count');
    expect(faceOf(s.byId[t.habit]!)).toBe('text');
  });

  it('draws a пункт neutral whatever its old status; a result open, done or failed', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(glyphOf(s.byId[t.part]!)).toEqual({ shape: 'circle', state: 'open' });
    expect(glyphOf(s.byId[t.habit]!, true)).toEqual({ shape: 'circle', state: 'day' });
    expect(glyphOf(s.byId[t.book]!)).toEqual({ shape: 'diamond', state: 'open' });
    expect(glyphOf(s.byId[t.late]!)).toEqual({ shape: 'diamond', state: 'failed' });
    // An old «передумал» is shown as an open result.
    expect(glyphOf(s.byId[t.dropped]!)).toEqual({ shape: 'diamond', state: 'open' });
    t.w.run((c) => cmd.close(c, t.book, 'done'));
    const done = glyphOf(t.w.snapshot.byId[t.book]!, true);
    expect(done).toEqual({ shape: 'diamond', state: 'done' });
    expect(glyphWords(done)).toBe('засчитан');
    expect(glyphWords({ shape: 'circle', state: 'open' })).toBeUndefined();
  });

  it('fills a result counted at least once; «Не вышло» stays as it is', () => {
    const t = tree();
    const glyph = (id: string) =>
      glyphOf(t.w.snapshot.byId[id]!, false, isCounted(t.w.snapshot, id));
    expect(glyph(t.book).state).toBe('open');
    t.w.run((c) => cmd.markDone(c, t.book, {}));
    expect(glyph(t.book)).toEqual({ shape: 'diamond', state: 'done' });
    t.w.run((c) => cmd.markDone(c, t.late, {}));
    expect(glyph(t.late).state).toBe('failed');
    // Marks on a пункт never fill anything.
    t.w.run((c) => cmd.markDone(c, t.habit, {}));
    expect(isCounted(t.w.snapshot, t.habit)).toBe(false);
    expect(glyph(t.habit).state).toBe('open');
  });

  it('writes a result’s share only when the goal counts', () => {
    const counting = tree(100);
    expect(hasCounter(counting.w.snapshot, counting.book)).toBe(true);
    expect(metaOf(counting.w.snapshot, counting.book)).toEqual({
      text: '+3 к цели',
      tone: 'plain',
    });
    expect(metaOf(counting.w.snapshot, counting.part)).toBeUndefined();
    const binary = tree(1);
    expect(hasCounter(binary.w.snapshot, binary.goal)).toBe(false);
    expect(metaOf(binary.w.snapshot, binary.book)).toBeUndefined();
    expect(metaOf(binary.w.snapshot, binary.late)).toEqual({
      text: 'не вышло · вырубался после пар',
      tone: 'signal',
    });
  });

  it('shows the day’s marks in day view: ×N and the first line', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(metaOf(s, t.part, { count: 2, text: 'утром' })).toEqual({
      text: '×2 · утром',
      tone: 'accent',
    });
    expect(metaOf(s, t.book, { count: 1 })).toEqual({ text: '×1', tone: 'accent' });
  });
});
