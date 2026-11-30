/** Effective state (SPEC 6.4) and helpers derived from it. Computed, never stored. */
import type { EffectiveState, Entry, Id, Mark, Node, Snapshot, Status } from './model';

/**
 * First rule that applies: removed (node or ancestor) → own status if not
 * active → closedWithAncestor → active. For a `link`: its target's own status.
 */
export function effectiveState(snapshot: Snapshot, id: Id): EffectiveState {
  throw new Error('not implemented');
}

/** Own status; for a `link`, its target's. `undefined` if unresolved. */
export function ownStatus(snapshot: Snapshot, id: Id): Status | undefined {
  throw new Error('not implemented');
}

/** Removed itself or through an ancestor. */
export function isHidden(snapshot: Snapshot, id: Id): boolean {
  throw new Error('not implemented');
}

/** Effective state is `active`. */
export function isOpen(snapshot: Snapshot, id: Id): boolean {
  throw new Error('not implemented');
}

/**
 * Descendants whose own status is active and that are not removed: the list
 * behind "Closed along: N" (model C2). `repeat` nodes first.
 */
export function openDescendants(snapshot: Snapshot, id: Id): Node[] {
  throw new Error('not implemented');
}

/** Visible `leading` descendants with own status active (model C3 warning). */
export function openLeadingInside(snapshot: Snapshot, id: Id): Node[] {
  throw new Error('not implemented');
}

/** Every visible `task` and `leading` inside is done, and there is at least one (model C5). */
export function allInsideDone(snapshot: Snapshot, id: Id): boolean {
  throw new Error('not implemented');
}

/** Entries without `removed`. */
export function visibleEntries(mark: Mark): Entry[] {
  throw new Error('not implemented');
}

/** A mark with at least one visible entry (SPEC 7.3). */
export function isDoneMark(mark: Mark): boolean {
  throw new Error('not implemented');
}
