import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { progress } from '../../core/progress';
import { World } from '../../core/test-utils';
import { dayMark, dayRowText, dayRows, daysOf, lineText, marksOfDay } from './days';

function diary() {
  const w = new World();
  const goal = w.goal('Теннис', 1);
  const serve = w.add(goal, 'task', 'Подача');
  const wall = w.add(serve, 'task', 'Об стенку');
  const run = w.add(goal, 'repeat', 'Бег');
  w.run((c) => cmd.markDone(c, serve, { note: 'вторая подача\nпошла' }));
  w.advance(60);
  w.run((c) => cmd.markDone(c, serve, {}));
  w.run((c) => cmd.markDone(c, goal, { note: 'думал о цели' }));
  w.run((c) => cmd.markDone(c, wall, { date: '2026-11-28', title: 'старый заголовок' }));
  w.run((c) => cmd.markDone(c, run, { date: '2026-11-29' }));
  return { w, goal, serve, wall, run };
}

describe('days', () => {
  it('gathers the days of a node and everything below, newest first', () => {
    const t = diary();
    const days = daysOf(t.w.snapshot, t.goal);
    expect(days.map((d) => d.date)).toEqual(['2026-11-30', '2026-11-29', '2026-11-28']);
    const today = days[0]!;
    expect(today.lines.map((l) => [l.title, l.own, l.text])).toEqual([
      ['Подача', false, 'вторая подача\nпошла'],
      ['Подача', false, undefined],
      ['Теннис', true, 'думал о цели'],
    ]);
    // An older entry's title is its line.
    expect(days[2]!.lines[0]!.text).toBe('старый заголовок');
    expect(daysOf(t.w.snapshot, t.serve).map((d) => d.date)).toEqual(['2026-11-30', '2026-11-28']);
  });

  it('keeps the days of a deleted пункт in its goal, under its title', () => {
    const t = diary();
    t.w.run((c) => cmd.remove(c, t.serve));
    const lines = daysOf(t.w.snapshot, t.goal).flatMap((d) => d.lines);
    const wall = lines.find((l) => l.title === 'Об стенку')!;
    expect(wall.removed).toBe(true);
    expect(lines.filter((l) => l.title === 'Подача').every((l) => l.removed)).toBe(true);
    expect(lines.find((l) => l.title === 'Бег')!.removed).toBe(false);
  });

  it('leaves out removed marks and entries', () => {
    const t = diary();
    const mark = Object.values(t.w.snapshot.marks).find((m) => m.node === t.run)!;
    t.w.run((c) => cmd.removeMark(c, mark.id));
    expect(daysOf(t.w.snapshot, t.goal).map((d) => d.date)).toEqual(['2026-11-30', '2026-11-28']);
  });

  it('counts a node’s own marks of a day: ×N and the first line', () => {
    const t = diary();
    expect(dayMark(t.w.snapshot, t.serve, t.w.today)).toEqual({ count: 2, text: 'вторая подача' });
    expect(dayMark(t.w.snapshot, t.wall, t.w.today)).toBeUndefined();
    const day = marksOfDay(t.w.snapshot, t.w.today);
    expect([...day.keys()].sort()).toEqual([t.goal, t.serve].sort());
    expect(day.get(t.goal)).toEqual({ count: 1, text: 'думал о цели' });
  });

  it('reads how a result closed: an old «Готово» mark is an approach, «Отпущено: причина» a line', () => {
    const w = new World();
    const goal = w.goal('Теннис', 3);
    const cup = w.add(goal, 'leading', 'Кубок');
    const final = w.add(goal, 'leading', 'Финал');
    w.run((c) => cmd.markDone(c, cup, {}));
    w.advance(10);
    w.run((c) => cmd.close(c, cup, 'done'));
    w.advance(10);
    w.run((c) => cmd.close(c, final, 'failed', 'травма'));
    const lines = daysOf(w.snapshot, goal, w.events)[0]!.lines;
    expect(lines.map((l) => [l.title, l.kind, lineText(l)])).toEqual([
      ['Кубок', 'mark', undefined],
      ['Кубок', 'done', undefined],
      ['Финал', 'released', 'Отпущено: травма'],
    ]);
    // Without the log the same mark is a plain one, and the failure is not known.
    expect(daysOf(w.snapshot, goal)[0]!.lines.map((l) => l.kind)).toEqual(['mark', 'mark']);
    // A note written on the «Готово» mark later stays with it.
    const done = lines[1]!;
    w.run((c) => cmd.editEntry(c, done.mark!, done.entry!, { note: 'в трёх сетах' }));
    const after = daysOf(w.snapshot, goal, w.events)[0]!.lines[1]!;
    expect(lineText(after)).toBe('в трёх сетах');
  });

  it('shows a day as one row «×N», every own approach, and of the пункты below only lines', () => {
    const t = diary();
    // A пункт: its own approaches, ×N only when N > 1.
    const serve = dayRows(daysOf(t.w.snapshot, t.serve));
    expect(serve.map((r) => [r.date, dayRowText(r), r.lines.map((l) => l.text)])).toEqual([
      ['2026-11-30', ' · ×2', ['вторая подача\nпошла', undefined]],
      ['2026-11-28', '', ['старый заголовок']],
    ]);
    // A parent: the names of the пункты below whose approaches say nothing.
    const rows = dayRows(daysOf(t.w.snapshot, t.goal));
    expect(rows.map((r) => [r.date, dayRowText(r), r.lines.map((l) => l.text)])).toEqual([
      ['2026-11-30', ' · Подача ×2', ['вторая подача\nпошла', 'думал о цели']],
      ['2026-11-29', ' · Бег', []],
      ['2026-11-28', '', ['старый заголовок']],
    ]);
    t.w.run((c) => cmd.markDone(c, t.goal, {}));
    t.w.run((c) => cmd.markDone(c, t.run, {}));
    t.w.run((c) => cmd.markDone(c, t.run, {}));
    const [today] = dayRows(daysOf(t.w.snapshot, t.goal));
    expect(dayRowText(today!)).toBe(' · ×2 · Подача ×2, Бег ×2');
  });

  it('counts letting go as a line, «Не вышло» of a day as a line with its reason, not a try', () => {
    const w = new World();
    const goal = w.goal('Теннис', 3);
    const final = w.add(goal, 'leading', 'Финал');
    w.run((c) => cmd.markDone(c, final, {}));
    w.run((c) => cmd.markMissed(c, final, { reason: 'дождь' }));
    w.run((c) => cmd.close(c, final, 'dropped', 'не моё'));
    const [row] = dayRows(daysOf(w.snapshot, final, w.events));
    // Only the try that happened counts: «3 дек», no «×2».
    expect(row!.count).toBe(1);
    expect(dayRowText(row!)).toBe('');
    expect(row!.lines.map((l) => [l.kind, lineText(l)])).toEqual([
      ['mark', undefined],
      ['missed', 'Не вышло: дождь'],
      ['released', 'Отпущено: не моё'],
    ]);
  });

  it('writes into an empty approach: only it changes, not the counter, not other days', () => {
    const w = new World();
    const goal = w.goal('Забеги', 10);
    const run = w.add(goal, 'leading', 'Забег');
    w.run((c) => cmd.markDone(c, run, { date: '2026-11-29' }));
    w.run((c) => cmd.markDone(c, run, {}));
    w.run((c) => cmd.markDone(c, run, { note: 'темп 5:30' }));
    w.run((c) => cmd.markDone(c, run, {}));
    const today = () => dayRows(daysOf(w.snapshot, run))[0]!;
    // Every own approach is a line, the empty ones too.
    expect(today().lines.map((l) => l.text)).toEqual([undefined, 'темп 5:30', undefined]);
    const before = progress(w.snapshot, goal);
    const empty = today().lines[2]!;
    w.run((c) => cmd.editEntry(c, empty.mark!, empty.entry!, { note: 'финиш' }));
    expect(today().lines.map((l) => l.text)).toEqual([undefined, 'темп 5:30', 'финиш']);
    expect(today().count).toBe(3);
    expect(progress(w.snapshot, goal)).toBe(before);
    const other = dayRows(daysOf(w.snapshot, run))[1]!;
    expect([other.date, other.count, other.lines.map((l) => l.text)]).toEqual([
      '2026-11-29',
      1,
      [undefined],
    ]);
    // At the parent the пункт's empty approaches stay a name in the row.
    const parent = dayRows(daysOf(w.snapshot, goal))[0]!;
    expect(dayRowText(parent)).toBe(' · Забег ×3');
    expect(parent.lines.map((l) => l.text)).toEqual(['темп 5:30', 'финиш']);
  });

  it('×N counts only tries that happened: «Не вышло» never adds to it', () => {
    const w = new World();
    const goal = w.goal('Забеги', 5);
    const run = w.add(goal, 'leading', 'Забег');
    const park = w.add(goal, 'leading', 'Старт');
    // A day with only «Не вышло»: no number, sienna.
    w.run((c) => cmd.markMissed(c, run, { reason: 'дождь' }));
    expect(dayMark(w.snapshot, run, w.today)).toEqual({ count: 0, missed: true, text: 'дождь' });
    // A try and a «Не вышло» the same day: one try, the glyph indigo.
    w.run((c) => cmd.markDone(c, park, {}));
    w.run((c) => cmd.markMissed(c, park, { reason: 'судорога' }));
    expect(dayMark(w.snapshot, park, w.today)).toEqual({ count: 1, text: 'судорога' });
    w.run((c) => cmd.markDone(c, park, {}));
    expect(dayMark(w.snapshot, park, w.today)?.count).toBe(2);
    // Days of the goal: the silent tries are names with their real count;
    // «Не вышло» stays a line of its own and adds no name.
    const [row] = dayRows(daysOf(w.snapshot, goal));
    expect(dayRowText(row!)).toBe(' · Старт ×2');
    expect(row!.lines.map((l) => lineText(l))).toEqual(['Не вышло: дождь', 'Не вышло: судорога']);
    const [own] = dayRows(daysOf(w.snapshot, park));
    expect(own!.count).toBe(2);
    expect(dayRowText(own!)).toBe(' · ×2');
  });
});
