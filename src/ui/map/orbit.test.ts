import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { markId } from '../../core/ids';
import { World } from '../../core/test-utils';
import { dotAt, orbitDots, orbitFor, photoIndex, towardIndex } from './orbit';

const DAY = 86_400_000;

describe('orbit of days', () => {
  it('lights a day by own marks and by marks toward the node, one dot per day', () => {
    const w = new World();
    const goal = w.goal();
    const war = w.add(goal, 'leading', 'Война и мир');
    const pages = w.add(goal, 'repeat', '10 страниц');
    // Today: own mark and a habit toward it: still one dot.
    w.run((c) => cmd.markDone(c, war, { note: 'сам' }));
    w.run((c) => cmd.markDone(c, pages, { toward: war, note: 'в наушниках' }));
    // Two days ago: only through the habit.
    w.now -= 2 * DAY;
    w.run((c) => cmd.markDone(c, pages, { toward: war }));
    // Ten days ago: out of the window.
    w.now -= 8 * DAY;
    w.run((c) => cmd.markDone(c, war, {}));
    w.now += 10 * DAY;

    const days = orbitFor(w.snapshot, war, w.today);
    expect(days).toHaveLength(7);
    expect(days[0]!.date).toBe('2026-11-24');
    expect(days[6]!.date).toBe(w.today);
    expect(days.map((d) => d.lit)).toEqual([false, false, false, false, true, false, true]);
    expect(days[6]!.sources).toHaveLength(2);
    expect(days[6]!.note).toBe('сам');
    expect(days[4]!.sources).toEqual([
      { node: pages, via: pages, mark: markId(pages, '2026-11-28') },
    ]);
    // The habit's own orbit has its marks, not the result's.
    expect(orbitFor(w.snapshot, pages, w.today).filter((d) => d.lit)).toHaveLength(2);
  });

  it('skips planned, hidden and removed marks and reports photos', () => {
    const w = new World();
    const goal = w.goal();
    const habit = w.add(goal, 'repeat', 'Привычка');
    w.run((c) => cmd.planToday(c, habit));
    expect(orbitFor(w.snapshot, habit, w.today).some((d) => d.lit)).toBe(false);
    const { events } = w.run((c) => cmd.markDone(c, habit, {}));
    const entry = (events[0]!.data as { entry: { id: string } }).entry.id;
    const photo = w.run((c) =>
      cmd.attachPhoto(c, markId(habit, w.today), entry, {
        media_type: 'image/jpeg',
        size: 10,
        sha256: 'a'.repeat(64),
        extension: 'jpg',
      }),
    ).events[0]!.target;
    const indexes = { toward: towardIndex(w.snapshot), photos: photoIndex(w.snapshot) };
    expect(orbitFor(w.snapshot, habit, w.today, indexes)[6]).toMatchObject({ lit: true, photo });
    w.run((c) => cmd.removeMark(c, markId(habit, w.today)));
    expect(orbitFor(w.snapshot, habit, w.today)[6]!.lit).toBe(false);
  });

  it('places the dots in a row over the title and finds the one under the cursor', () => {
    const dots = orbitDots({ x: 0, y: 100, w: 190 });
    expect(dots).toHaveLength(7);
    expect(dots[0]!.x).toBeGreaterThan(0);
    expect(dots[0]!.x).toBeLessThan(dots[6]!.x);
    expect(dots[6]!.x).toBeLessThan(190);
    expect(new Set(dots.map((d) => d.y)).size).toBe(1);
    expect(dots.every((d) => d.y < 100)).toBe(true);
    expect(dotAt(dots, dots[2]!.x + 1, dots[2]!.y)).toBe(2);
    expect(dotAt(dots, -50, -50)).toBe(-1);
  });
});
