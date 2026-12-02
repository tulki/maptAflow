import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { canHoldSteps, flattenTree } from './tree';

function books() {
  const w = new World();
  const goal = w.goal('Прочитать 100 книг', 100);
  const war = w.add(goal, 'leading', 'Война и мир');
  const tom1 = w.add(war, 'task', 'Том 1');
  const tom2 = w.add(war, 'task', 'Том 2');
  const pages = w.add(goal, 'repeat', '10 страниц в день');
  const anna = w.add(goal, 'leading', 'Анна Каренина');
  const hidden = w.add(goal, 'task', 'Удалённый');
  w.run((c) => cmd.close(c, anna, 'done'));
  w.run((c) => cmd.remove(c, hidden));
  return { w, goal, war, tom1, tom2, pages, anna };
}

describe('flattenTree', () => {
  it('lists the whole tree with depth, done results in place, without deleted nodes', () => {
    const t = books();
    expect(flattenTree(t.w.snapshot, t.goal)).toEqual([
      { kind: 'node', id: t.war, depth: 0 },
      { kind: 'node', id: t.tom1, depth: 1 },
      { kind: 'node', id: t.tom2, depth: 1 },
      { kind: 'node', id: t.pages, depth: 0 },
      { kind: 'node', id: t.anna, depth: 0 },
    ]);
  });

  it('adds "+ Добавить пункт" rows and the inline input', () => {
    const t = books();
    const rows = flattenTree(t.w.snapshot, t.goal, {
      addUnder: new Set([t.goal, t.war]),
      inputUnder: t.tom2,
    });
    expect(rows.filter((r) => r.kind !== 'node')).toEqual([
      { kind: 'input', parent: t.tom2, depth: 2 },
      { kind: 'add', parent: t.war, depth: 1 },
      { kind: 'add', parent: t.goal, depth: 0 },
    ]);
  });

  it('does not nest into an old habit', () => {
    const t = books();
    expect(canHoldSteps(t.w.snapshot.byId[t.pages])).toBe(false);
    expect(canHoldSteps(t.w.snapshot.byId[t.war])).toBe(true);
    expect(canHoldSteps(undefined)).toBe(false);
  });
});
