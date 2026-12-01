/** App state on Solid signals over the snapshot (TZ §4.6). Read-only for the UI. */
import { createMemo, createSignal } from 'solid-js';
import { initialClock } from '../core/hlc';
import type { ClockState, GoalNode, Id, MaptaEvent, Snapshot, Violation } from '../core/model';
import { progress } from '../core/progress';
import { emptySnapshot } from '../core/reduce';
import { validate } from '../core/rules';
import { goals as allGoals } from '../core/tree';
import type { LoadedState } from '../storage/port';

export interface Store {
  /** Loaded from storage. */
  ready: () => boolean;
  snapshot: () => Snapshot;
  events: () => MaptaEvent[];
  clock: () => ClockState;
  /** Goals that are not hidden, in order. */
  goals: () => GoalNode[];
  /** Progress per visible goal. */
  progress: (goalId: Id) => number;
  /** Invariant violations, e.g. after a merge (reported, never repaired). */
  violations: () => Violation[];
  /** Replace the whole state. Only `app` calls this. */
  set: (state: LoadedState) => void;
}

/** Create inside a Solid root (memos need an owner). */
export function createStore(): Store {
  const [state, setState] = createSignal<LoadedState>({
    snapshot: emptySnapshot(),
    events: [],
    clock: initialClock(''),
  });
  const [ready, setReady] = createSignal(false);
  const snapshot = () => state().snapshot;
  const goals = createMemo(() => allGoals(snapshot()).filter((g) => !g.removed));
  const progressByGoal = createMemo(() => {
    const s = snapshot();
    return new Map(goals().map((g) => [g.id, progress(s, g.id)] as const));
  });
  const violations = createMemo(() => validate(snapshot()));
  return {
    ready,
    snapshot,
    events: () => state().events,
    clock: () => state().clock,
    goals,
    progress: (goalId) => progressByGoal().get(goalId) ?? progress(snapshot(), goalId),
    violations,
    set(next) {
      setState(next);
      setReady(true);
    },
  };
}
