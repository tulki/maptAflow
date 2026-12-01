/** Goal progress (SPEC 9, model D8). Computed, never stored. */
import {
  DEFAULT_WEIGHT,
  type Hlc,
  type Id,
  type MaptaEvent,
  type Node,
  type Snapshot,
  type Timestamp,
} from './model';
import { replayEach } from './reduce';
import { isHidden } from './state';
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

/**
 * Nodes that count: `leading` (or `link` to a `leading`), own status `done`,
 * not removed (nor its target), no `leading` ancestor in this tree.
 */
export function countedNodes(snapshot: Snapshot, goalId: Id): Node[] {
  return topLeading(snapshot, goalId)
    .filter(({ leading }) => leading.type === 'leading' && leading.status === 'done')
    .map(({ node }) => node);
}

/** Sum of `weight` of counted nodes in the goal's tree. */
export function progress(snapshot: Snapshot, goalId: Id): number {
  return topLeading(snapshot, goalId)
    .filter(({ leading }) => leading.type === 'leading' && leading.status === 'done')
    .reduce((sum, { leading }) => sum + weightOf(leading), 0);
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
    if (!event.type.startsWith('node.')) return;
    const next = progress(snapshot, goalId);
    if (next === current) return;
    changes.push({
      event: event.id,
      at: event.at,
      hlc: event.hlc,
      before: current,
      after: next,
      cause: event.target,
    });
    current = next;
  });
  return changes;
}
