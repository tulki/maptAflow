import { describe, expect, it } from 'vitest';
import type { App } from '../app';
import * as cmd from '../core/commands';
import { addDays } from '../core/time';
import { World } from '../core/test-utils';
import { markOnShownDay } from './actions';
import { dayEntries } from './days/days';
import { shiftDay, showToday, shownDay } from './days/dayView';

/** Just enough of the app for a mark: the world's snapshot and markDone. */
function appOf(w: World): App {
  return {
    store: { snapshot: () => w.snapshot },
    commands: {
      markDone: (id: string, options: Parameters<typeof cmd.markDone>[2]) =>
        Promise.resolve(w.run((c) => cmd.markDone(c, id, options))),
    },
  } as unknown as App;
}

describe('a click on a glyph and Space on the map', () => {
  it('mark the day shown, like the panel’s button', async () => {
    const w = new World();
    const run = w.add(w.goal('Забеги', 10), 'leading', 'Забег');
    const app = appOf(w);
    showToday();
    await markOnShownDay(app, run);
    expect(dayEntries(w.snapshot, run, shownDay())?.entries).toHaveLength(1);
    // ← one day: the mark goes to that day, today is not touched.
    shiftDay(-1);
    const yesterday = shownDay();
    await markOnShownDay(app, run);
    await markOnShownDay(app, run);
    expect(dayEntries(w.snapshot, run, yesterday)?.entries).toHaveLength(2);
    expect(dayEntries(w.snapshot, run, addDays(yesterday, 1))?.entries).toHaveLength(1);
    // → never goes past today.
    shiftDay(5);
    expect(shownDay()).toBe(addDays(yesterday, 1));
    showToday();
  });
});
