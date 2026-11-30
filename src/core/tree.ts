/** Tree navigation over the snapshot indexes. Removed nodes are included; filter by state. */
import type { GoalNode, Id, Node, Snapshot } from './model';

export function getNode(snapshot: Snapshot, id: Id): Node | undefined {
  throw new Error('not implemented');
}

/** Children in sibling order (order, then id). `null` = nodes with `parent: null`. */
export function children(snapshot: Snapshot, id: Id | null): Node[] {
  throw new Error('not implemented');
}

/** Ancestors from the parent up to the root. Stops if the data contains a cycle. */
export function ancestors(snapshot: Snapshot, id: Id): Node[] {
  throw new Error('not implemented');
}

/** Root to node, inclusive: breadcrumbs. */
export function pathTo(snapshot: Snapshot, id: Id): Node[] {
  throw new Error('not implemented');
}

/** All descendants, depth-first in sibling order. */
export function descendants(snapshot: Snapshot, id: Id): Node[] {
  throw new Error('not implemented');
}

/** The goal whose tree contains the node, or `null` for loose nodes. */
export function goalOf(snapshot: Snapshot, id: Id): GoalNode | null {
  throw new Error('not implemented');
}

/** IDs of every node in the same tree as `id` (goal first), or `[]` for loose nodes. */
export function treeOf(snapshot: Snapshot, id: Id): Id[] {
  throw new Error('not implemented');
}

/** All goals in sibling order, including removed ones. */
export function goals(snapshot: Snapshot): GoalNode[] {
  throw new Error('not implemented');
}

/** True if `ancestorId` is `id` itself or one of its ancestors. */
export function isAncestorOrSelf(snapshot: Snapshot, ancestorId: Id, id: Id): boolean {
  throw new Error('not implemented');
}
