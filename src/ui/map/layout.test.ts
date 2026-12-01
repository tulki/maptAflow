import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { curve, dimmed, hitTest, isInside, layoutTree, SIZE, type MapItem } from './layout';

function books() {
  const w = new World();
  const goal = w.goal('Прочитать 100 книг', 100);
  const war = w.add(goal, 'leading', 'Война и мир');
  const tom1 = w.add(war, 'task', 'Том 1');
  const tom2 = w.add(war, 'task', 'Том 2');
  const ch = w.add(tom2, 'task', 'Главы 6–10');
  const pages = w.add(goal, 'repeat', '10 страниц');
  const anna = w.add(goal, 'leading', 'Анна Каренина');
  const hidden = w.add(goal, 'task', 'Скрытое');
  w.run((c) => cmd.close(c, anna, 'done'));
  w.run((c) => cmd.remove(c, hidden));
  return { w, goal, war, tom1, tom2, ch, pages, anna, hidden };
}

const overlap = (a: MapItem, b: MapItem) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('map layout', () => {
  it('puts the goal on the left and children in columns by depth', () => {
    const t = books();
    const l = layoutTree(t.w.snapshot, t.goal);
    const goal = l.byKey.get(t.goal)!;
    expect(goal).toMatchObject({ kind: 'goal', x: 0, w: SIZE.goalW, h: SIZE.goalH, depth: 0 });
    const war = l.byKey.get(t.war)!;
    const tom2 = l.byKey.get(t.tom2)!;
    const ch = l.byKey.get(t.ch)!;
    expect(war.x).toBe(SIZE.goalW + SIZE.colGap);
    expect(tom2.x).toBe(war.x + SIZE.nodeW + SIZE.colGap);
    expect(ch.x).toBeGreaterThan(tom2.x);
    expect(l.byKey.has(t.hidden)).toBe(false);
    expect(war.parent).toBe(t.goal);
    expect(l.kids.get(t.goal)).toEqual([t.war, t.pages, `done:${t.goal}`]);
  });

  it('folds done results and unfolds them on request', () => {
    const t = books();
    const folded = layoutTree(t.w.snapshot, t.goal);
    expect(folded.byKey.get(`done:${t.goal}`)).toMatchObject({ ids: [t.anna], open: false });
    expect(folded.byKey.has(t.anna)).toBe(false);
    const open = layoutTree(t.w.snapshot, t.goal, { unfolded: new Set([t.goal]) });
    expect(open.byKey.has(t.anna)).toBe(true);
    expect(open.byKey.get(`done:${t.goal}`)?.open).toBe(true);
  });

  it('never overlaps items and keeps room for orbits, captions and the label', () => {
    const t = books();
    const l = layoutTree(t.w.snapshot, t.goal, { next: t.ch, addUnder: t.war });
    for (const a of l.items)
      for (const b of l.items) if (a !== b) expect(overlap(a, b)).toBe(false);
    const war = l.byKey.get(t.war)!;
    const pages = l.byKey.get(t.pages)!;
    expect(war).toMatchObject({ orbit: true, caption: true });
    expect(pages.orbit).toBe(true);
    // Room above the habit for its orbit: the item above it ends earlier.
    const warBand = l.subtree.get(t.war)!;
    expect(pages.y - (warBand.y + warBand.h)).toBeGreaterThanOrEqual(SIZE.rowGap + SIZE.orbit - 1);
    expect(l.byKey.get(`add:${t.war}`)).toMatchObject({ kind: 'add', parent: t.war });
  });

  it('never moves a node or its children when "+ шаг" appears under it', () => {
    const t = books();
    const before = layoutTree(t.w.snapshot, t.goal);
    for (const under of [t.war, t.tom1, t.ch]) {
      const after = layoutTree(t.w.snapshot, t.goal, { addUnder: under });
      for (const key of [under, ...(before.kids.get(under) ?? [])]) {
        expect(after.byKey.get(key)?.y).toBe(before.byKey.get(key)?.y);
      }
      const add = after.byKey.get(`add:${under}`)!;
      const node = after.byKey.get(under)!;
      expect(add.x).toBeGreaterThan(node.x);
      for (const other of after.items) if (other !== add) expect(overlap(add, other)).toBe(false);
    }
  });

  it('centres a parent on its children and reports subtree boxes', () => {
    const t = books();
    const l = layoutTree(t.w.snapshot, t.goal);
    const tom2 = l.byKey.get(t.tom2)!;
    const ch = l.byKey.get(t.ch)!;
    expect(tom2.y + tom2.h / 2).toBeCloseTo(ch.y + ch.h / 2);
    const box = l.subtree.get(t.war)!;
    expect(box.x).toBe(l.byKey.get(t.war)!.x);
    expect(box.x + box.w).toBe(ch.x + ch.w);
    expect(l.bounds.w).toBe(box.x + box.w);
  });

  it('draws soft curves from the right side of the parent to the left of the child', () => {
    const t = books();
    const l = layoutTree(t.w.snapshot, t.goal);
    const edge = l.edges.find((e) => e.to === t.war)!;
    const goal = l.byKey.get(t.goal)!;
    expect(edge.x1).toBe(goal.x + goal.w);
    const [c1x, c1y, c2x, c2y, x2, y2] = curve(edge);
    expect(c1y).toBe(edge.y1);
    expect(c2y).toBe(edge.y2);
    expect(c1x).toBe(c2x);
    expect([x2, y2]).toEqual([edge.x2, edge.y2]);
  });

  it('finds items by point and by ancestry', () => {
    const t = books();
    const l = layoutTree(t.w.snapshot, t.goal);
    const ch = l.byKey.get(t.ch)!;
    expect(hitTest(l, ch.x + 5, ch.y + 5)?.key).toBe(t.ch);
    expect(hitTest(l, -100, -100)).toBeUndefined();
    expect(isInside(l, t.ch, t.war)).toBe(true);
    expect(isInside(l, t.pages, t.war)).toBe(false);
  });

  it('gives nothing for an unknown root and dims what closed along', () => {
    const t = books();
    expect(layoutTree(t.w.snapshot, 'nope').items).toEqual([]);
    t.w.run((c) => cmd.close(c, t.tom2, 'dropped', 'не надо'));
    expect(dimmed(t.w.snapshot, t.ch)).toBe(true);
    expect(dimmed(t.w.snapshot, t.tom2)).toBe(false);
  });

  it('lays out 500 nodes quickly', () => {
    const w = new World();
    const goal = w.goal('Большая', 10);
    const parents = [goal];
    for (let i = 0; i < 500; i++) {
      const parent = parents[Math.floor(i / 4)] ?? goal;
      parents.push(w.add(parent, parent === goal ? 'leading' : 'task', `Пункт ${i}`));
    }
    const start = performance.now();
    const l = layoutTree(w.snapshot, goal);
    const ms = performance.now() - start;
    expect(l.items.length).toBeGreaterThanOrEqual(501);
    expect(ms).toBeLessThan(100);
    for (let i = 1; i < l.items.length; i++) {
      const a = l.items[i - 1]!;
      const b = l.items[i]!;
      if (a.depth === b.depth) expect(overlap(a, b)).toBe(false);
    }
  });
});
