/** Goal progress (SPEC 9, model D8). Computed, never stored. */
import {
  DEFAULT_WEIGHT,
  type Entry,
  type Hlc,
  type Id,
  type MaptaEvent,
  type Mark,
  type Node,
  type Snapshot,
  type Timestamp,
} from './model';
import { replayEach } from './reduce';
import { isHidden, visibleEntries } from './state';
import { children } from './tree';

/** The `leading` node a node counts as: itself, or a link's target. */
function leadingOf(snapshot: Snapshot, node: Node): Node | undefined {
  if (node.type === 'leading') return node;
  if (node.type !== 'link') return undefined;
  const target = snapshot.byId[node.ref];
  if (!target || target.type !== 'leading' || isHidden(snapshot, target.id)) return undefined;
  return target;
}

function weightOf(node: Node): number {
  return node.type === 'leading' ? (node.weight ?? DEFAULT_WEIGHT) : 0;
}

/**
 * Visible nodes of the goal's tree that are `leading` or link to a `leading`
 * and have no `leading` ancestor in this tree. Nothing below a `leading` is visited.
 */
function topLeading(snapshot: Snapshot, goalId: Id): Array<{ node: Node; leading: Node }> {
  const goal = snapshot.byId[goalId];
  if (!goal || goal.type !== 'goal' || goal.removed) return [];
  const result: Array<{ node: Node; leading: Node }> = [];
  const seen = new Set<Id>([goalId]);
  const visit = (parentId: Id) => {
    for (const child of children(snapshot, parentId)) {
      if (seen.has(child.id) || child.removed) continue;
      seen.add(child.id);
      const leading = leadingOf(snapshot, child);
      if (leading) result.push({ node: child, leading });
      if (child.type !== 'leading') visit(child.id);
    }
  };
  visit(goalId);
  return result;
}

/** A counted entry with the date of its mark. */
export interface CountedEntry {
  entry: Entry;
  date: Mark['date'];
}

/** Moments in time: timestamps carry their offset, so compare them as instants. */
const instant = (at: Timestamp) => Date.parse(at);

/**
 * The times a node happened, as a result counts them (SPEC 9): every visible
 * entry of its marks made while the node was `leading` (from the log; marks
 * made while it was a пункт stay effort for good) — but not the one «Готово»
 * wrote itself (T4: it has the time of the closing) — and, when there are
 * none and the node was closed `done` while `leading`, that one entry:
 * «done» means at least once.
 */
export function countedEntries(snapshot: Snapshot, node: Node): CountedEntry[] {
  if (node.type === 'goal' || node.type === 'link') return [];
  const after = (at: Timestamp) => leadingAt(snapshot, node, at);
  const closedAt = doneSince(snapshot, node) ? node.closed_at : undefined;
  const all: CountedEntry[] = [];
  for (const id of snapshot.marksByNode[node.id] ?? []) {
    const mark = snapshot.marks[id];
    if (!mark || mark.removed) continue;
    for (const entry of visibleEntries(mark)) {
      // «Не вышло» of a day is a try, not a time it happened: +0.
      if (entry.failed) continue;
      if (after(entry.at)) all.push({ entry, date: mark.date });
    }
  }
  // Exactly one entry is «Готово»'s own: the last one with the closing time
  // (times are to the second, so an approach may share it).
  const own = closedAt === undefined ? -1 : all.findLastIndex(({ entry }) => entry.at === closedAt);
  const approaches = all.filter((_, i) => i !== own);
  if (approaches.length > 0 || closedAt === undefined) return approaches;
  return all.slice(0, 1);
}

/**
 * Whether the node was `leading` at a moment, by its changes of type in the
 * log: the last change at or before it decides; before the first change, the
 * type it changed from; never changed, its type now.
 */
export function leadingAt(snapshot: Snapshot, node: Node, at: Timestamp): boolean {
  const changes = snapshot.typeChanges[node.id] ?? [];
  if (changes.length === 0) return node.type === 'leading';
  const moment = instant(at);
  const last = changes.findLast((change) => instant(change.at) <= moment);
  return (last ? last.to : changes[0]!.from) === 'leading';
}

/** Closed `done` while it was `leading` (a пункт done does not count). */
function doneSince(snapshot: Snapshot, node: Node): node is Node & { closed_at?: Timestamp } {
  if (node.type === 'goal' || node.type === 'link' || node.status !== 'done') return false;
  return !node.closed_at || leadingAt(snapshot, node, node.closed_at);
}

/** How many times a node happened: its approaches, at least 1 when it is `done`. */
export function occurrences(snapshot: Snapshot, node: Node): number {
  const counted = countedEntries(snapshot, node).length;
  return doneSince(snapshot, node) ? Math.max(counted, 1) : counted;
}

/**
 * Nodes that count: `leading` (or `link` to a `leading`) that happened at
 * least once (an entry in its marks, or own status `done`), not removed (nor
 * its target), no `leading` ancestor in this tree.
 */
export function countedNodes(snapshot: Snapshot, goalId: Id): Node[] {
  return topLeading(snapshot, goalId)
    .filter(({ leading }) => occurrences(snapshot, leading) > 0)
    .map(({ node }) => node);
}

/**
 * The goal's progress (SPEC 9): for every result that counts,
 * max(approaches in its marks, done ? 1 : 0) × weight.
 */
export function progress(snapshot: Snapshot, goalId: Id): number {
  return topLeading(snapshot, goalId).reduce(
    (sum, { leading }) => sum + occurrences(snapshot, leading) * weightOf(leading),
    0,
  );
}

/** The tree contains at least one visible `leading` node (model C8). */
export function hasLeading(snapshot: Snapshot, goalId: Id): boolean {
  return topLeading(snapshot, goalId).length > 0;
}

/** One change of a goal's progress, "before → after, because…" (model K5). */
export interface ProgressChange {
  event: Id;
  at: Timestamp;
  hlc: Hlc;
  before: number;
  after: number;
  /** The node whose change moved the counter. */
  cause: Id;
}

/** Every change of the goal's progress over the log, oldest first. */
export function progressHistory(events: readonly MaptaEvent[], goalId: Id): ProgressChange[] {
  const changes: ProgressChange[] = [];
  let current = 0;
  replayEach(events, (snapshot, event) => {
    if (!event.type.startsWith('node.') && !event.type.startsWith('mark.')) return;
    const next = progress(snapshot, goalId);
    if (next === current) return;
    changes.push({
      event: event.id,
      at: event.at,
      hlc: event.hlc,
      before: current,
      after: next,
      // A mark's change: the node it is on.
      cause: snapshot.marks[event.target]?.node ?? event.target,
    });
    current = next;
  });
  return changes;
}
