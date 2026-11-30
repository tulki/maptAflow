/** To-do list for a date and the next step of a goal (TZ §5, §7.7; model T). */
import type { Entry, Id, LocalDate, RepeatRule, Snapshot } from './model';

/** Why a node is in the list. */
export type TodoReason = 'repeat' | 'planned' | 'due';

export interface TodoItem {
  node: Id;
  reasons: TodoReason[];
  /** Today's mark, if any. */
  mark?: Id;
  /** Visible entries of today's mark: the item stays with a tick and the times. */
  entries: Entry[];
  /** For a `task` due earlier than the date: its `due` ("Due was …"). */
  overdue?: LocalDate;
}

export interface TodoGroup {
  goal: Id;
  items: TodoItem[];
}

/** The schedule falls on the date (SPEC 6.5). No schedule = never. */
export function isScheduled(rule: RepeatRule | undefined, date: LocalDate): boolean {
  throw new Error('not implemented');
}

/**
 * Tree nodes with effective state active that are due on `date`: `repeat` by
 * schedule, nodes with a planned mark for `date`, `task` with `due` ≤ `date`.
 * Grouped by goal, in goal order then tree order.
 */
export function todoFor(snapshot: Snapshot, date: LocalDate): TodoGroup[] {
  throw new Error('not implemented');
}

/**
 * First open node of the tree in order that has no open children and is not a
 * `note`; on a tie, the one planned for `today` (TZ §5).
 */
export function nextStep(snapshot: Snapshot, goalId: Id, today: LocalDate): Id | null {
  throw new Error('not implemented');
}
