/** Goal progress (SPEC 9, model D8). Computed, never stored. */
import type { Hlc, Id, MaptaEvent, Node, Snapshot, Timestamp } from './model';

/** Sum of `weight` of counted nodes in the goal's tree. */
export function progress(snapshot: Snapshot, goalId: Id): number {
  throw new Error('not implemented');
}

/**
 * Nodes that count: `leading` (or `link` to a `leading`), own status `done`,
 * not removed (nor its target), no `leading` ancestor in this tree.
 */
export function countedNodes(snapshot: Snapshot, goalId: Id): Node[] {
  throw new Error('not implemented');
}

/** The tree contains at least one visible `leading` node (model C8). */
export function hasLeading(snapshot: Snapshot, goalId: Id): boolean {
  throw new Error('not implemented');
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
  throw new Error('not implemented');
}
