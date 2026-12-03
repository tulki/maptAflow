import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { markId } from '../../core/ids';
import { progress } from '../../core/progress';
import { visibleEntries } from '../../core/state';
import { World } from '../../core/test-utils';
import { dayEntries, dayMark, takeBackOf } from './days';

/** «−1» as the panel runs it: what `takeBackOf` picks, then `takeBack`. */
function minus(w: World, node: string, date: string) {
  const take = takeBackOf(w.snapshot, node, date);
  if (take) w.run((c) => cmd.takeBack(c, take.mark, take.entry));
  return take;
}

const count = (w: World, node: string, date: string) =>
  dayEntries(w.snapshot, node, date)?.entries.length ?? 0;

describe('the panel acts on the day shown', () => {
  it('marks another day, not today', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, { date: '2026-11-28' }));
    expect(count(w, run, '2026-11-28')).toBe(1);
    expect(count(w, run, w.today)).toBe(0);
    expect(progress(w.snapshot, g)).toBe(1);
  });

  it('«−1» never touches another day', () => {
    const w = new World();
    const g = w.goal('Забеги', 10);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, { date: '2026-11-28' }));
    w.run((c) => cmd.markDone(c, run, { date: '2026-11-28' }));
    w.run((c) => cmd.markDone(c, run, {}));
    expect(minus(w, run, '2026-11-28')?.text).toBeUndefined();
    expect(count(w, run, '2026-11-28')).toBe(1);
    expect(count(w, run, w.today)).toBe(1);
    expect(progress(w.snapshot, g)).toBe(2);
    // The last one of a day takes the mark with it: no «planned» left behind.
    minus(w, run, '2026-11-28');
    expect(count(w, run, '2026-11-28')).toBe(0);
    expect(w.snapshot.marks[markId(run, '2026-11-28')]!.removed).toBe(true);
    expect(count(w, run, w.today)).toBe(1);
    // A day without approaches: nothing to take back.
    expect(takeBackOf(w.snapshot, run, '2026-11-27')).toBeUndefined();
  });

  it('«−1» takes an approach without a line first, then asks about one with a line', () => {
    const w = new World();
    const train = w.add(w.goal(), 'task', 'Растяжка');
    w.run((c) => cmd.markDone(c, train, { note: 'спина' }));
    w.run((c) => cmd.markDone(c, train, {}));
    w.run((c) => cmd.markDone(c, train, { note: 'ноги' }));
    // The approach without a line goes, though it is not the last.
    expect(minus(w, train, w.today)?.text).toBeUndefined();
    const left = dayEntries(w.snapshot, train, w.today)!.entries.map((e) => e.note);
    expect(left).toEqual(['спина', 'ноги']);
    // Only lines are left: the last of them, with its words for the question.
    expect(takeBackOf(w.snapshot, train, w.today)?.text).toBe('ноги');
  });

  it('«Не вышло» of a day is +0, a sienna day, and stays a reason', () => {
    const w = new World();
    const g = w.goal('Турниры', 10);
    const cup = w.add(g, 'leading', 'Турнир');
    w.run((c) => cmd.setWeight(c, cup, 3));
    w.run((c) => cmd.markMissed(c, cup, { date: '2026-11-28', reason: 'проиграл в 1/8' }));
    expect(progress(w.snapshot, g)).toBe(0);
    expect(dayMark(w.snapshot, cup, '2026-11-28')).toMatchObject({ count: 0, missed: true });
    // The result stays open: it may still happen.
    expect(w.node(cup)?.status).toBe('active');
    w.run((c) => cmd.markDone(c, cup, {}));
    expect(progress(w.snapshot, g)).toBe(3);
    // «−1» asks before it takes the reason away.
    expect(takeBackOf(w.snapshot, cup, '2026-11-28')?.text).toBe('Не вышло: проиграл в 1/8');
  });

  it('«Не вышло» needs a reason and a result', () => {
    const w = new World();
    const g = w.goal('Турниры', 10);
    const cup = w.add(g, 'leading', 'Турнир');
    const train = w.add(g, 'task', 'Тренировка');
    expect(w.attempt((c) => cmd.markMissed(c, cup, { reason: '  ' })).ok).toBe(false);
    expect(w.attempt((c) => cmd.markMissed(c, train, { reason: 'лень' })).ok).toBe(false);
    const mark = w.snapshot.marks[markId(cup, w.today)];
    expect(mark ? visibleEntries(mark) : []).toHaveLength(0);
  });

  it('«−1» on a day with a try and a «Не вышло» takes back the try, not the «Не вышло»', () => {
    const w = new World();
    const g = w.goal('Забеги', 5);
    const run = w.add(g, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, { note: 'темп 5:30' }));
    w.advance(1);
    w.run((c) => cmd.markMissed(c, run, { reason: 'судорога' }));
    // The try has a line: ask about it, never about the later «Не вышло».
    expect(takeBackOf(w.snapshot, run, w.today)?.text).toBe('темп 5:30');
    minus(w, run, w.today);
    expect(dayMark(w.snapshot, run, w.today)).toMatchObject({ count: 0, missed: true });
    expect(progress(w.snapshot, g)).toBe(0);
    // A silent try after the «Не вышло» goes first, without a question.
    w.run((c) => cmd.markDone(c, run, {}));
    w.advance(1);
    w.run((c) => cmd.markMissed(c, run, { reason: 'дождь' }));
    expect(takeBackOf(w.snapshot, run, w.today)?.text).toBeUndefined();
    minus(w, run, w.today);
    expect(dayMark(w.snapshot, run, w.today)).toMatchObject({ count: 0, missed: true });
    // Only «Не вышло» is left: the last of them, after the question.
    expect(takeBackOf(w.snapshot, run, w.today)?.text).toBe('Не вышло: дождь');
  });
});
