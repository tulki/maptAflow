import { describe, expect, it } from 'vitest';
import * as cmd from './commands';
import { markId } from './ids';
import { nodeTimeline, pathMoments } from './moments';
import { World } from './test-utils';

describe('pathMoments (TZ §5)', () => {
  it('is empty for a new goal and for a loose node', () => {
    const w = new World();
    const g = w.goal();
    expect(pathMoments(w.snapshot, w.events, g)).toEqual([]);
    expect(pathMoments(w.snapshot, w.events, 'nope')).toEqual([]);
  });

  it('picks first mark, longest pause, last failure and last reopening', () => {
    const w = new World();
    const g = w.goal('Книги', 10);
    const r = w.add(g, 'repeat', 'Чтение');
    const l = w.add(g, 'leading', 'Улисс');
    const other = w.add(w.goal('Другая'), 'repeat', 'Не отсюда');
    w.run((c) => cmd.markDone(c, other, { date: '2026-01-01' }));
    for (const date of ['2026-11-01', '2026-11-03', '2026-11-20', '2026-11-21']) {
      w.run((c) => cmd.markDone(c, r, { date }));
    }
    w.run((c) => cmd.planToday(c, l));
    w.run((c) => cmd.close(c, l, 'failed', 'не моё сейчас'));
    w.advance(5);
    w.run((c) => cmd.reopen(c, l));
    expect(pathMoments(w.snapshot, w.events, g)).toEqual([
      { kind: 'firstMark', date: '2026-11-01', node: r },
      { kind: 'comeback', from: '2026-11-03', to: '2026-11-20', days: 17, node: r },
      { kind: 'lastFailure', at: '2026-11-30T12:00:00+05:00', node: l, reason: 'не моё сейчас' },
      { kind: 'lastReopen', at: '2026-11-30T12:05:00+05:00', node: l },
    ]);
  });

  it('has no pause for marks on following days', () => {
    const w = new World();
    const g = w.goal();
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r, { date: '2026-11-29' }));
    w.run((c) => cmd.markDone(c, r));
    expect(pathMoments(w.snapshot, w.events, g).map((m) => m.kind)).toEqual(['firstMark']);
  });
});

describe('nodeTimeline (TZ §7.5)', () => {
  it('lists events and done marks of a node, newest first', () => {
    const w = new World();
    const g = w.goal();
    const war = w.add(g, 'leading', 'Война и мир');
    const pages = w.add(g, 'repeat', '10 страниц');
    const folder = w.add(g, 'note', 'Папка');
    w.run((c) => cmd.markDone(c, pages, { date: '2026-11-29', toward: war }));
    w.run((c) => cmd.planToday(c, war));
    w.advance(60);
    w.run((c) => cmd.rename(c, war, 'Война и мир, том 1'));
    w.run((c) => cmd.setType(c, war, 'task'));
    w.run((c) => cmd.move(c, war, folder));
    w.run((c) => cmd.close(c, war, 'failed', 'тяжело'));
    w.run((c) => cmd.remove(c, war));
    w.run((c) => cmd.restore(c, war));
    w.run((c) => cmd.editNotes(c, war, 'не попадает в путь'));

    const timeline = nodeTimeline(w.snapshot, w.events, war);
    expect(timeline.map((i) => i.kind)).toEqual([
      'restored',
      'removed',
      'status',
      'moved',
      'type',
      'renamed',
      'created',
      'mark',
    ]);
    expect(timeline[2]).toMatchObject({ from: 'active', to: 'failed', reason: 'тяжело' });
    expect(timeline[3]).toMatchObject({ to: folder });
    expect(timeline[5]).toMatchObject({ from: 'Война и мир', to: 'Война и мир, том 1' });
    expect(timeline[7]).toEqual({
      kind: 'mark',
      date: '2026-11-29',
      mark: markId(pages, '2026-11-29'),
      entries: 1,
      from: pages,
    });
    expect(nodeTimeline(w.snapshot, w.events, pages).find((i) => i.kind === 'mark')).toMatchObject({
      toward: war,
    });
  });
});
