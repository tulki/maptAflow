/**
 * What a goal shows next to its title: the one source for the map, the goal
 * header, the sidebar and «Сегодня». Pure; tested in Node.
 */
import type { ClosedStatus, GoalNode, Id, LocalDate, Snapshot } from '../../core/model';
import { progress } from '../../core/progress';
import { localDateOf } from '../../core/time';
import { dayMonth } from '../format';
import { strings } from '../strings';

const NONE = { kind: 'none', text: '' } as const;

export type GoalBadge =
  /** An open binary goal: nothing is written (`text` is empty). */
  | { kind: 'none'; text: '' }
  /** An open goal with a counter: "3 из 5". */
  | { kind: 'counter'; points: number; target: number; ratio: number; text: string }
  /** A closed goal, whatever its target: "Пройдено · 1 декабря". */
  | { kind: 'closed'; status: ClosedStatus; date?: LocalDate; text: string };

/**
 * The badge of `goalId`. `points` may be passed when the caller already has the
 * goal's progress (the store keeps it); otherwise it is computed.
 */
export function goalBadge(snapshot: Snapshot, goalId: Id, points?: number): GoalBadge {
  const goal = snapshot.byId[goalId];
  if (!goal || goal.type !== 'goal') return NONE;
  if (goal.status !== 'active') return closedBadge(goal);
  if (goal.target <= 1) return NONE;
  const p = points ?? progress(snapshot, goalId);
  return {
    kind: 'counter',
    points: p,
    target: goal.target,
    ratio: Math.max(0, Math.min(1, p / goal.target)),
    text: strings.badge.of(p, goal.target),
  };
}

function closedBadge(goal: GoalNode): GoalBadge {
  const status = goal.status as ClosedStatus;
  const word = strings.badge.closed[status];
  // The date of the closing event (the reducer copies its `at` into `closed_at`).
  if (!goal.closed_at) return { kind: 'closed', status, text: word };
  const date = localDateOf(goal.closed_at);
  return { kind: 'closed', status, date, text: strings.badge.closedOn(word, dayMonth(date)) };
}
