/**
 * The "Список" view of a goal: the tree as rows with depth and rows for
 * "+ Добавить пункт". No folding and no counts (simplified UI, item 8).
 * Pure; tested in Node.
 */
import type { Id, Node, Snapshot } from '../../core/model';
import { children } from '../../core/tree';

export type TreeRow =
  | { kind: 'node'; id: Id; depth: number }
  | { kind: 'add'; parent: Id; depth: number }
  | { kind: 'input'; parent: Id; depth: number };

export interface FlattenOptions {
  /** Parents that get a "+ Добавить пункт" row after their children. */
  addUnder?: ReadonlySet<Id>;
  /** The parent the inline input is open under; it takes the place of its add row. */
  inputUnder?: Id;
}

/** Rows of the goal's tree below the goal (depth 0 = the goal's children). Deleted nodes are left out. */
export function flattenTree(
  snapshot: Snapshot,
  goalId: Id,
  options: FlattenOptions = {},
): TreeRow[] {
  const rows: TreeRow[] = [];
  const seen = new Set<Id>([goalId]);
  const visit = (parentId: Id, depth: number) => {
    for (const kid of children(snapshot, parentId)) {
      if (kid.removed || seen.has(kid.id)) continue;
      seen.add(kid.id);
      rows.push({ kind: 'node', id: kid.id, depth });
      visit(kid.id, depth + 1);
    }
    if (options.inputUnder === parentId) rows.push({ kind: 'input', parent: parentId, depth });
    else if (options.addUnder?.has(parentId)) rows.push({ kind: 'add', parent: parentId, depth });
  };
  visit(goalId, 0);
  return rows;
}

/**
 * Can a пункт be added inside? Not into an old habit (always a leaf in the
 * model) or a link, not into a deleted node.
 */
export function canHoldSteps(node: Node | undefined): boolean {
  return !!node && node.type !== 'repeat' && node.type !== 'link' && !node.removed;
}
