/**
 * What may be done (TZ §6, model rules C, K, T, S) and invariant checks
 * (SPEC 6.7). Every refusal carries a code and a Russian message for the UI.
 */
import type {
  ClosedStatus,
  Id,
  LocalDate,
  NodeType,
  RepeatRule,
  RuleResult,
  Snapshot,
  Violation,
} from './model';

/** Closing statuses offered for a type (model C11). */
export function allowedStatuses(type: NodeType): ClosedStatus[] {
  throw new Error('not implemented');
}

/** `target ≥ 1` integer, non-empty title and criterion. */
export function canCreateGoal(input: {
  title: string;
  target: number;
  criterion: string;
}): RuleResult {
  throw new Error('not implemented');
}

/** Parent exists, is not `repeat`; a `leading` gets no `leading` ancestor; not `goal`. */
export function canCreateNode(
  snapshot: Snapshot,
  parent: Id,
  type: NodeType,
  title: string,
): RuleResult {
  throw new Error('not implemented');
}

/** Non-empty title. */
export function canRename(snapshot: Snapshot, id: Id, title: string): RuleResult {
  throw new Error('not implemented');
}

/** No cycle; not under `repeat`; no leading into leading; a goal does not move (S1). */
export function canMove(snapshot: Snapshot, id: Id, newParent: Id): RuleResult {
  throw new Error('not implemented');
}

/** S2: not to/from `goal`; a node with children not to `repeat`; K4. */
export function canSetType(snapshot: Snapshot, id: Id, type: NodeType): RuleResult {
  throw new Error('not implemented');
}

/** The node is done and would become `leading`: the UI asks "Count it?" first (K3). */
export function needsCountConfirmation(snapshot: Snapshot, id: Id, type: NodeType): boolean {
  throw new Error('not implemented');
}

/** `leading`, integer `n ≥ 1`. */
export function canSetWeight(snapshot: Snapshot, id: Id, n: number): RuleResult {
  throw new Error('not implemented');
}

/** `repeat`; `null` clears; otherwise a supported RRULE subset (SPEC 6.5). */
export function canSetRepeat(snapshot: Snapshot, id: Id, rule: RepeatRule | null): RuleResult {
  throw new Error('not implemented');
}

/** `task`; `null` clears; otherwise a valid local date. */
export function canSetDue(snapshot: Snapshot, id: Id, due: LocalDate | null): RuleResult {
  throw new Error('not implemented');
}

/** Goal fields: `target ≥ 1`, non-empty title and criterion. */
export function canEditGoal(
  snapshot: Snapshot,
  id: Id,
  changes: { title?: string; target?: number; criterion?: string },
): RuleResult {
  throw new Error('not implemented');
}

/**
 * Status allowed for the type (C11); reason required for `failed`/`dropped`
 * (D4); goal `done` only if progress ≥ target or no `leading` in the tree (C8).
 * Open `leading` inside do not block (C3).
 */
export function canClose(
  snapshot: Snapshot,
  id: Id,
  status: ClosedStatus,
  reason?: string,
): RuleResult {
  throw new Error('not implemented');
}

/** Own status is not `active`. */
export function canReopen(snapshot: Snapshot, id: Id): RuleResult {
  throw new Error('not implemented');
}

export function canRemove(snapshot: Snapshot, id: Id): RuleResult {
  throw new Error('not implemented');
}

export function canRestore(snapshot: Snapshot, id: Id): RuleResult {
  throw new Error('not implemented');
}

/** Any node except `goal`, in any status, any date (T1, T6). */
export function canMark(snapshot: Snapshot, nodeId: Id, date: LocalDate): RuleResult {
  throw new Error('not implemented');
}

/** Like `canMark`, and no mark for that node and date yet (T2). */
export function canPlan(snapshot: Snapshot, nodeId: Id, date: LocalDate): RuleResult {
  throw new Error('not implemented');
}

/** `toward` is never a `goal` (T9). `null` clears. */
export function canSetToward(snapshot: Snapshot, markId: Id, toward: Id | null): RuleResult {
  throw new Error('not implemented');
}

/** Invariant violations of the snapshot (SPEC 6.7, model D1–D7). Reported, never repaired. */
export function validate(snapshot: Snapshot): Violation[] {
  throw new Error('not implemented');
}
