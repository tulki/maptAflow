/** Effective state (SPEC 6.4) and helpers derived from it. Computed, never stored. */
import type { EffectiveState, Entry, Id, Mark, Node, Snapshot, Status } from './model';
import { ancestors, children } from './tree';

/** Own status of a node; for a `link`, its target's. */
function statusOf(snapshot: Snapshot, node: Node): Status | undefined {
  if (node.type !== 'link') return node.status;
  const target = snapshot.byId[node.ref];
  return target && target.type !== 'link' ? target.status : undefined;
}

/**
 * First rule that applies: removed (node or ancestor) → own status if not
 * active → closedWithAncestor → active. For a `link`: its target's own status.
 * An unknown ID counts as removed.
 */
export function effectiveState(snapshot: Snapshot, id: Id): EffectiveState {
  const node = snapshot.byId[id];
  if (!node) return 'removed';
  const chain = ancestors(snapshot, id);
  if (node.removed || chain.some((a) => a.removed)) return 'removed';
  const own = statusOf(snapshot, node);
  if (own && own !== 'active') return own;
  if (chain.some((a) => (statusOf(snapshot, a) ?? 'active') !== 'active')) {
    return 'closedWithAncestor';
  }
  return 'active';
}

/** Own status; for a `link`, its target's. `undefined` if unresolved. */
export function ownStatus(snapshot: Snapshot, id: Id): Status | undefined {
  const node = snapshot.byId[id];
  return node ? statusOf(snapshot, node) : undefined;
}

/** Removed itself or through an ancestor. */
export function isHidden(snapshot: Snapshot, id: Id): boolean {
  return effectiveState(snapshot, id) === 'removed';
}

/** Effective state is `active`. */
export function isOpen(snapshot: Snapshot, id: Id): boolean {
  return effectiveState(snapshot, id) === 'active';
}

/**
 * Visible descendants reached only through nodes with own status `active`
 * (not counting `id` itself), in depth-first order.
 */
function openSubtree(snapshot: Snapshot, id: Id): Node[] {
  const result: Node[] = [];
  const seen = new Set<Id>([id]);
  const visit = (parentId: Id) => {
    for (const child of children(snapshot, parentId)) {
      if (seen.has(child.id) || child.removed) continue;
      seen.add(child.id);
      if (child.type === 'link' || child.status !== 'active') continue;
      result.push(child);
      visit(child.id);
    }
  };
  visit(id);
  return result;
}

/**
 * Descendants with own status active, not removed, and not already closed by
 * a closed node between them and `id`: the list behind "Closed along: N"
 * (model C2). `repeat` nodes first.
 */
export function openDescendants(snapshot: Snapshot, id: Id): Node[] {
  const open = openSubtree(snapshot, id);
  return [...open.filter((n) => n.type === 'repeat'), ...open.filter((n) => n.type !== 'repeat')];
}

/** Visible `leading` descendants with own status active (model C3 warning). */
export function openLeadingInside(snapshot: Snapshot, id: Id): Node[] {
  return openSubtree(snapshot, id).filter((n) => n.type === 'leading');
}

/** What closing the node would bring along, without closing it (C2, C3). */
export interface ClosePreview {
  /** Open descendants that would be closed with it, `repeat` first. */
  open: Id[];
  /** "Поднять выше" moves them to the node's parent: not offered for a goal (no parent). */
  canMoveUp: boolean;
  /** Open `leading` inside that would not count. */
  openLeading: Id[];
}

/** The consequences `close` reports, computed for the current state. An unknown ID gives nothing. */
export function closePreview(snapshot: Snapshot, id: Id): ClosePreview {
  const node = snapshot.byId[id];
  if (!node) return { open: [], canMoveUp: false, openLeading: [] };
  return {
    open: openDescendants(snapshot, id).map((n) => n.id),
    canMoveUp: node.parent !== null,
    openLeading: openLeadingInside(snapshot, id).map((n) => n.id),
  };
}

/**
 * Hint "Внутри не осталось открытых шагов — закрыть?" (model C5): no visible
 * `task` or `leading` inside is still open, and at least one of them is done.
 * Failed and dropped ones do not block the hint.
 */
export function allInsideDone(snapshot: Snapshot, id: Id): boolean {
  const steps: Node[] = [];
  const seen = new Set<Id>([id]);
  const visit = (parentId: Id) => {
    for (const child of children(snapshot, parentId)) {
      if (seen.has(child.id) || child.removed) continue;
      seen.add(child.id);
      if (child.type === 'task' || child.type === 'leading') steps.push(child);
      visit(child.id);
    }
  };
  visit(id);
  const status = (n: Node) => (n.type === 'link' ? undefined : n.status);
  return !steps.some((n) => status(n) === 'active') && steps.some((n) => status(n) === 'done');
}

/** Entries without `removed`. */
export function visibleEntries(mark: Mark): Entry[] {
  return mark.entries.filter((e) => !e.removed);
}

/** A mark with at least one visible entry (SPEC 7.3). */
export function isDoneMark(mark: Mark): boolean {
  return mark.entries.some((e) => !e.removed);
}
