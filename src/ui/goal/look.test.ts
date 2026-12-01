import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { dayName, faceOf, glyphOf, metaOf } from './look';

function tree() {
  const w = new World();
  const goal = w.goal('100 книг', 100);
  const book = w.add(goal, 'leading', 'Записки из подполья');
  const part1 = w.add(book, 'task', 'Часть I');
  const part2 = w.add(book, 'task', 'Часть II');
  const habit = w.add(goal, 'repeat', 'Чтение 30 минут');
  const folder = w.add(goal, 'note', 'Клуб');
  const late = w.add(goal, 'task', 'Читать по 2 часа');
  w.run((c) => cmd.close(c, part1, 'done'));
  w.run((c) => cmd.close(c, late, 'failed', 'вырубался после пар'));
  return { w, goal, book, part1, part2, habit, folder, late };
}

describe('node look', () => {
  it('gives the type as a shape and the status as a state', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(glyphOf(s.byId[t.part2]!)).toEqual({ shape: 'circle', state: 'open' });
    expect(glyphOf(s.byId[t.part2]!, true)).toEqual({ shape: 'circle', state: 'next' });
    expect(glyphOf(s.byId[t.part1]!)).toEqual({ shape: 'circle', state: 'done' });
    expect(glyphOf(s.byId[t.book]!)).toEqual({ shape: 'diamond', state: 'open' });
    expect(glyphOf(s.byId[t.habit]!)).toEqual({ shape: 'square', state: 'open' });
    expect(glyphOf(s.byId[t.late]!)).toEqual({ shape: 'circle', state: 'failed' });
    expect(glyphOf(s.byId[t.folder]!).shape).toBe('none');
    t.w.run((c) => cmd.close(c, t.folder, 'done'));
    expect(glyphOf(t.w.snapshot.byId[t.folder]!)).toEqual({ shape: 'circle', state: 'done' });
  });

  it('sets what counts in Literata, the process in Golos, folders as a label', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(faceOf(s.byId[t.goal]!)).toBe('count');
    expect(faceOf(s.byId[t.book]!)).toBe('count');
    expect(faceOf(s.byId[t.part2]!)).toBe('text');
    expect(faceOf(s.byId[t.habit]!)).toBe('text');
    expect(faceOf(s.byId[t.folder]!)).toBe('folder');
  });

  it('writes the mono line: weight and steps, "далее", the reason of a failure', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(metaOf(s, t.book)).toEqual({ text: '+1 к цели · 1 из 2 шагов', tone: 'plain' });
    expect(metaOf(s, t.part2, true)).toEqual({ text: 'далее', tone: 'accent' });
    expect(metaOf(s, t.late)).toEqual({
      text: 'не получилось · вырубался после пар',
      tone: 'signal',
    });
    expect(metaOf(s, t.part2)).toBeUndefined();
    expect(metaOf(s, t.habit)).toBeUndefined();
    expect(metaOf(s, t.goal)).toBeUndefined();
  });

  it('names the day of the week', () => {
    expect(dayName('2026-12-01')).toBe('вт');
    expect(dayName('2026-11-29')).toBe('вс');
  });
});
