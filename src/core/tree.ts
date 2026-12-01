/** Tree navigation over the snapshot indexes. Removed nodes are included; filter by state. */
import { ROOT_KEY, type GoalNode, type Id, type Node, type Snapshot } from './model';

export function getNode(snapshot: Snapshot, id: Id): Node | undefined {
  return snapshot.byId[id];
}

/** Children in sibling order (order, then id). `null` = nodes with `parent: null`. */
export function children(snapshot: Snapshot, id: Id | null): Node[] {
  const ids = snapshot.childrenByParent[id ?? ROOT_KEY] ?? [];
  const result: Node[] = [];
  for (const childId of ids) {
    const child = snapshot.byId[childId];
    if (child) result.push(child);
  }
  return result;
}

/** Ancestors from the parent up to the root. Stops if the data contains a cycle. */
export function ancestors(snapshot: Snapshot, id: Id): Node[] {
  const result: Node[] = [];
  const seen = new Set<Id>([id]);
  let parentId = snapshot.byId[id]?.parent ?? null;
  while (parentId !== null && !seen.has(parentId)) {
    const parent = snapshot.byId[parentId];
    if (!parent) break;
    result.push(parent);
    seen.add(parentId);
    parentId = parent.parent;
  }
  return result;
}

/** Root to node, inclusive: breadcrumbs. */
export function pathTo(snapshot: Snapshot, id: Id): Node[] {
  const node = snapshot.byId[id];
  if (!node) return [];
  return [...ancestors(snapshot, id).reverse(), node];
}

/** All descendants, depth-first in sibling order. */
export function descendants(snapshot: Snapshot, id: Id): Node[] {
  const result: Node[] = [];
  const seen = new Set<Id>([id]);
  const visit = (parentId: Id) => {
    for (const child of children(snapshot, parentId)) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      result.push(child);
      visit(child.id);
    }
  };
  visit(id);
  return result;
}

/** The goal whose tree contains the node, or `null` for loose nodes. */
export function goalOf(snapshot: Snapshot, id: Id): GoalNode | null {
  const node = snapshot.byId[id];
  if (!node) return null;
  const chain = ancestors(snapshot, id);
  const root = chain.length > 0 ? (chain[chain.length - 1] as Node) : node;
  return root.type === 'goal' && root.parent === null ? root : null;
}

/** IDs of every node in the same tree as `id` (goal first), or `[]` for loose nodes. */
export function treeOf(snapshot: Snapshot, id: Id): Id[] {
  const goal = goalOf(snapshot, id);
  if (!goal) return [];
  return [goal.id, ...descendants(snapshot, goal.id).map((n) => n.id)];
}

/** All goals in sibling order, including removed ones. */
export function goals(snapshot: Snapshot): GoalNode[] {
  return children(snapshot, null).filter((n): n is GoalNode => n.type === 'goal');
}

/** True if `ancestorId` is `id` itself or one of its ancestors. */
export function isAncestorOrSelf(snapshot: Snapshot, ancestorId: Id, id: Id): boolean {
  return ancestorId === id || ancestors(snapshot, id).some((n) => n.id === ancestorId);
}
