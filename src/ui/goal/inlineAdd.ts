/**
 * "+ Добавить шаг" typed right in the list (docs/design/v2 §5): Enter adds
 * the next sibling, Tab makes it a child of the previous one, Shift+Tab
 * lifts it a level, Esc cancels. Pure; tested in Node.
 */
import type { Id, Snapshot } from '../../core/model';
import { children } from '../../core/tree';
import { canHoldSteps } from './tree';

export interface AddState {
  /** Where the next step goes. */
  parent: Id;
  /** The step added last under `parent`, the one Tab nests under. */
  prev?: Id;
}

/** Tab: the previous step (the last added, else the last child) becomes the parent. */
export function indent(snapshot: Snapshot, state: AddState): AddState | null {
  const prevId =
    state.prev ??
    children(snapshot, state.parent)
      .filter((n) => !n.removed)
      .at(-1)?.id;
  if (!prevId) return null;
  const prev = snapshot.byId[prevId];
  return canHoldSteps(prev) ? { parent: prevId } : null;
}

/** Shift+Tab: back to the parent's level, after the parent; never above the goal. */
export function outdent(snapshot: Snapshot, goalId: Id, state: AddState): AddState | null {
  if (state.parent === goalId) return null;
  const parent = snapshot.byId[state.parent];
  if (!parent || parent.parent === null) return null;
  return { parent: parent.parent, prev: parent.id };
}

/** After Enter added `created`: the next one goes beside it. */
export function added(state: AddState, created: Id): AddState {
  return { parent: state.parent, prev: created };
}
