import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { dayMark } from '../days/days';
import { faceOf, glyphOf, glyphWords, hasCounter, kindOf, metaOf, missedWords } from './look';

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

  it('draws a пункт as a circle, a result as a diamond; no status fills it for good', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(glyphOf(s.byId[t.part]!)).toEqual({ shape: 'circle', state: 'open' });
    expect(glyphOf(s.byId[t.book]!)).toEqual({ shape: 'diamond', state: 'open' });
    // An old «Не вышло» for good is «отпущено» now: the glyph follows the day.
    expect(glyphOf(s.byId[t.late]!)).toEqual({ shape: 'diamond', state: 'open' });
    // An old «передумал» is shown as an open result.
    expect(glyphOf(s.byId[t.dropped]!)).toEqual({ shape: 'diamond', state: 'open' });
    expect(glyphWords({ shape: 'circle', state: 'open' })).toBeUndefined();
  });

  it('fills a glyph only when the node has a mark on the day shown', () => {
    const t = tree();
    const glyph = (id: string, date: string) =>
      glyphOf(t.w.snapshot.byId[id]!, dayMark(t.w.snapshot, id, date));
    t.w.run((c) => cmd.markDone(c, t.habit, {}));
    t.w.run((c) => cmd.markDone(c, t.book, { date: '2026-11-29' }));
    expect(glyph(t.habit, t.w.today)).toEqual({ shape: 'circle', state: 'marked' });
    expect(glyph(t.book, t.w.today)).toEqual({ shape: 'diamond', state: 'open' });
    expect(glyph(t.book, '2026-11-29')).toEqual({ shape: 'diamond', state: 'marked' });
    expect(glyphWords(glyph(t.habit, t.w.today))).toBe('есть отметка в этот день');
    // An old «Готово» no longer fills for good: only on the day of its mark.
    t.w.run((c) => cmd.close(c, t.book, 'done'));
    expect(glyph(t.book, t.w.today).state).toBe('marked');
    expect(glyph(t.book, '2026-11-28').state).toBe('open');
    // «Не вышло» of a day: sienna that day only; a try that did happen wins.
    t.w.run((c) => cmd.markMissed(c, t.dropped, { reason: 'дождь' }));
    expect(glyph(t.dropped, t.w.today)).toEqual({ shape: 'diamond', state: 'failed' });
    expect(glyph(t.dropped, '2026-11-29').state).toBe('open');
    t.w.run((c) => cmd.markDone(c, t.dropped, {}));
    expect(glyph(t.dropped, t.w.today).state).toBe('marked');
  });

  it('writes under a result how many times it happened, in indigo', () => {
    const counting = tree(100);
    const w = counting.w;
    // Weight 3: nothing counted yet, only the weight.
    expect(metaOf(w.snapshot, counting.book)).toEqual({ text: 'по +3', tone: 'accent' });
    w.run((c) => cmd.markDone(c, counting.book, { date: '2026-11-03' }));
    expect(metaOf(w.snapshot, counting.book)?.text).toBe('засчитано 3 ноя · по +3');
    w.run((c) => cmd.markDone(c, counting.book, {}));
    w.run((c) => cmd.markDone(c, counting.book, {}));
    expect(metaOf(w.snapshot, counting.book)?.text).toBe('засчитано 3 · по +3');
    // The day shown with two approaches: «×2» first.
    expect(metaOf(w.snapshot, counting.book, { count: 2 })?.text).toBe('×2 · засчитано 3 · по +3');
    expect(metaOf(w.snapshot, counting.book, { count: 1 })?.text).toBe('засчитано 3 · по +3');
    // Weight 1 and never counted: no line.
    const once = w.add(counting.goal, 'leading', 'Полумарафон');
    expect(metaOf(w.snapshot, once)).toBeUndefined();
    // An old «Готово» without marks: once, the day it was closed.
    w.run((c) => cmd.close(c, once, 'done'));
    expect(metaOf(w.snapshot, once)?.text).toBe('засчитано 30 ноя');
    expect(metaOf(w.snapshot, counting.part)).toBeUndefined();
    const binary = tree(1);
    expect(hasCounter(binary.w.snapshot, binary.goal)).toBe(false);
    expect(metaOf(binary.w.snapshot, binary.book)).toBeUndefined();
    // Without a counter: only the date of the last time, no count, no weight.
    binary.w.run((c) => cmd.markDone(c, binary.book, { date: '2026-11-02' }));
    binary.w.run((c) => cmd.markDone(c, binary.book, { date: '2026-11-05' }));
    expect(metaOf(binary.w.snapshot, binary.book)).toEqual({
      text: 'засчитано 5 ноя',
      tone: 'accent',
    });
    expect(metaOf(binary.w.snapshot, binary.book, { count: 2 })?.text).toBe('×2 · засчитано 5 ноя');
    expect(metaOf(binary.w.snapshot, binary.late)).toEqual({
      text: 'отпущено · вырубался после пар',
      tone: 'signal',
    });
  });

  it('shows «×N» for a пункт only when the day has more than one approach', () => {
    const t = tree();
    const s = t.w.snapshot;
    expect(metaOf(s, t.part, { count: 2, text: 'утром' })).toEqual({ text: '×2', tone: 'accent' });
    expect(metaOf(s, t.part, { count: 1 })).toBeUndefined();
  });

  it('says «не вышло» on a day with only «Не вышло», and never «×N» for it', () => {
    const w = new World();
    const goal = w.goal('Забеги', 5);
    const run = w.add(goal, 'leading', 'Забег');
    w.run((c) => cmd.markMissed(c, run, { reason: 'дождь' }));
    const day = dayMark(w.snapshot, run, w.today);
    expect(missedWords(day)).toBe('не вышло');
    expect(metaOf(w.snapshot, run, day)).toBeUndefined();
    // One try and a «Не вышло»: one try, no «×2», no «не вышло» words.
    w.run((c) => cmd.markDone(c, run, {}));
    const mixed = dayMark(w.snapshot, run, w.today);
    expect(missedWords(mixed)).toBeUndefined();
    expect(metaOf(w.snapshot, run, mixed)?.text).toBe('засчитано 30 ноя');
    expect(missedWords(undefined)).toBeUndefined();
  });
});
