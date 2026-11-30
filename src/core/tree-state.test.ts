import { describe, expect, it } from 'vitest';
import type { Node } from './model';
import { countedNodes, hasLeading, progress } from './progress';
import { snapshotFrom } from './reduce';
import * as rules from './rules';
import { effectiveState, isHidden, isOpen, ownStatus, visibleEntries } from './state';
import {
  ancestors,
  children,
  descendants,
  getNode,
  goalOf,
  goals,
  isAncestorOrSelf,
  pathTo,
  treeOf,
} from './tree';

const AT = '2026-11-30T12:00:00+05:00';
type Raw = { id: string; [field: string]: unknown };
const n = (x: Raw): Node =>
  ({
    parent: null,
    type: 'note',
    title: x.id,
    status: 'active',
    order: 'a0',
    created_at: AT,
    updated_at: AT,
    ...x,
  }) as Node;
const goal = (id: string, extra: Raw = { id }) =>
  n({ type: 'goal', target: 10, criterion: 'c', ...extra, id });

// g1: a (leading done w2) > a1 (leading done) ; b (note dropped) > b1 (task) ; hidden (removed) > h1
// g2: link → a ; link2 → missing ; loose note at root
const s = snapshotFrom({
  nodes: [
    goal('g1'),
    goal('g2', { id: 'g2', order: 'a1' }),
    n({ id: 'a', parent: 'g1', type: 'leading', status: 'done', weight: 2, order: 'a0' }),
    n({ id: 'a1', parent: 'a', type: 'leading', status: 'done' }),
    n({ id: 'b', parent: 'g1', status: 'dropped', reason: 'r', order: 'a1' }),
    n({ id: 'b1', parent: 'b', type: 'task' }),
    n({ id: 'hidden', parent: 'g1', removed: true, order: 'a2' }),
    n({ id: 'h1', parent: 'hidden', type: 'leading', status: 'done' }),
    n({ id: 'link', parent: 'g2', type: 'link', ref: 'a', status: undefined }),
    n({ id: 'link2', parent: 'g2', type: 'link', ref: 'missing', status: undefined, order: 'a1' }),
    n({ id: 'loose', order: 'a2' }),
  ],
});

describe('tree', () => {
  it('navigates parents, children and descendants', () => {
    expect(getNode(s, 'a')?.title).toBe('a');
    expect(children(s, 'g1').map((x) => x.id)).toEqual(['a', 'b', 'hidden']);
    expect(children(s, null).map((x) => x.id)).toEqual(['g1', 'g2', 'loose']);
    expect(ancestors(s, 'a1').map((x) => x.id)).toEqual(['a', 'g1']);
    expect(pathTo(s, 'b1').map((x) => x.id)).toEqual(['g1', 'b', 'b1']);
    expect(pathTo(s, 'nope')).toEqual([]);
    expect(descendants(s, 'g1').map((x) => x.id)).toEqual(['a', 'a1', 'b', 'b1', 'hidden', 'h1']);
    expect(goalOf(s, 'b1')?.id).toBe('g1');
    expect(goalOf(s, 'loose')).toBeNull();
    expect(goalOf(s, 'nope')).toBeNull();
    expect(treeOf(s, 'b')).toEqual(['g1', 'a', 'a1', 'b', 'b1', 'hidden', 'h1']);
    expect(treeOf(s, 'loose')).toEqual([]);
    expect(goals(s).map((x) => x.id)).toEqual(['g1', 'g2']);
    expect(isAncestorOrSelf(s, 'g1', 'a1')).toBe(true);
    expect(isAncestorOrSelf(s, 'b', 'a1')).toBe(false);
  });

  it('stops on cycles and missing parents', () => {
    const cyclic = snapshotFrom({
      nodes: [
        n({ id: 'x', parent: 'y' }),
        n({ id: 'y', parent: 'x' }),
        n({ id: 'z', parent: 'gone' }),
      ],
    });
    expect(ancestors(cyclic, 'x').map((x) => x.id)).toEqual(['y']);
    expect(ancestors(cyclic, 'z')).toEqual([]);
    expect(goalOf(cyclic, 'x')).toBeNull();
  });
});

describe('state', () => {
  it('computes effective state by the first rule that applies (SPEC 6.4)', () => {
    expect(effectiveState(s, 'h1')).toBe('removed');
    expect(effectiveState(s, 'nope')).toBe('removed');
    expect(effectiveState(s, 'b')).toBe('dropped');
    expect(effectiveState(s, 'b1')).toBe('closedWithAncestor');
    expect(effectiveState(s, 'g1')).toBe('active');
    expect(isHidden(s, 'hidden')).toBe(true);
    expect(isOpen(s, 'b1')).toBe(false);
  });

  it('gives a link its target status; an unresolved link stays open', () => {
    expect(ownStatus(s, 'link')).toBe('done');
    expect(effectiveState(s, 'link')).toBe('done');
    expect(ownStatus(s, 'link2')).toBeUndefined();
    expect(effectiveState(s, 'link2')).toBe('active');
    expect(ownStatus(s, 'nope')).toBeUndefined();
  });

  it('lists visible entries', () => {
    const mark = {
      id: 'm',
      node: 'b1',
      date: '2026-11-30',
      entries: [
        { id: 'e', at: AT },
        { id: 'f', at: AT, removed: true },
      ],
    };
    expect(visibleEntries(mark).map((e) => e.id)).toEqual(['e']);
  });
});

describe('progress', () => {
  it('counts the upper leading only, links in other trees, nothing hidden', () => {
    expect(countedNodes(s, 'g1').map((x) => x.id)).toEqual(['a']);
    expect(progress(s, 'g1')).toBe(2);
    expect(progress(s, 'g2')).toBe(2);
    expect(hasLeading(s, 'g2')).toBe(true);
    expect(progress(s, 'a')).toBe(0);
    expect(progress(s, 'nope')).toBe(0);
  });
});

describe('rules on odd data', () => {
  it('refuses status changes on links and other unusual requests', () => {
    expect(rules.canClose(s, 'link', 'done')).toMatchObject({
      error: { code: 'statusNotAllowed' },
    });
    expect(rules.canReopen(s, 'link')).toMatchObject({ error: { code: 'statusNotAllowed' } });
    expect(rules.canSetType(s, 'link', 'task')).toMatchObject({
      error: { code: 'typeNotAllowed' },
    });
    expect(rules.canClose(s, 'h1', 'done')).toMatchObject({ error: { code: 'removed' } });
    expect(rules.canMove(s, 'nope', 'g1')).toMatchObject({ error: { code: 'notFound' } });
    expect(rules.canMove(s, 'b1', 'nope')).toMatchObject({ error: { code: 'notFound' } });
    expect(rules.canSetType(s, 'b1', 'leading')).toEqual({ ok: true });
    expect(rules.canSetType(s, 'a1', 'leading')).toEqual({ ok: true });
    expect(rules.canMark(s, 'nope', '2026-11-30')).toMatchObject({ error: { code: 'notFound' } });
    expect(rules.canPlan(s, 'b1', 'bad')).toMatchObject({ error: { code: 'badDate' } });
    expect(rules.canRename(s, 'b1', 'x')).toEqual({ ok: true });
    expect(rules.needsCountConfirmation(s, 'nope', 'leading')).toBe(false);
    expect(rules.checkToward(s, undefined)).toEqual({ ok: true });
    expect(rules.canCreateGoal({ title: 'x', target: 2, criterion: 'c' })).toEqual({ ok: true });
  });

  it('reports a goal without a valid target and leading inside leading', () => {
    const odd = snapshotFrom({
      nodes: [
        goal('g', { id: 'g', target: 0 }),
        n({ id: 'l1', parent: 'g', type: 'leading' }),
        n({ id: 'l2', parent: 'l1', type: 'leading' }),
      ],
    });
    expect(
      rules
        .validate(odd)
        .map((v) => v.code)
        .sort(),
    ).toEqual(['goal', 'leadingInLeading']);
  });
});
