/** Short descriptions of nodes and goals for lists. */
import { isDoneMark } from '../core/state';
import type { Id, LocalDate, Node, Snapshot, Weekday } from '../core/model';
import { parseRepeat } from '../core/todo';
import { treeOf } from '../core/tree';
import { shortDate } from './format';
import { strings } from './strings';

const WEEK: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Days of a schedule in Monday-first order; all seven for daily. */
export function scheduleDays(rule: string | undefined): Weekday[] {
  const parsed = rule ? parseRepeat(rule) : null;
  if (!parsed) return [];
  return parsed.freq === 'DAILY' ? [...WEEK] : WEEK.filter((d) => parsed.days.includes(d));
}

/** `+6`, `Пн Ср Пт`, `срок 28 ноя`. */
export function nodeMeta(node: Node): string | undefined {
  if (node.type === 'leading') return `+${node.weight ?? 1}`;
  if (node.type === 'repeat') {
    const days = scheduleDays(node.repeat);
    if (days.length === 7) return strings.node.everyDay;
    return days.length > 0 ? days.map((d) => strings.weekdays[d]).join(' ') : undefined;
  }
  if (node.type === 'task' && node.due)
    return `${strings.node.due.toLowerCase()} ${shortDate(node.due)}`;
  return undefined;
}

/** Date of the latest done mark anywhere in the goal's tree. */
export function lastMarkDate(snapshot: Snapshot, goalId: Id): LocalDate | undefined {
  const tree = new Set(treeOf(snapshot, goalId));
  let last: LocalDate | undefined;
  for (const mark of Object.values(snapshot.marks)) {
    if (!tree.has(mark.node) || mark.removed || !isDoneMark(mark)) continue;
    if (!last || mark.date > last) last = mark.date;
  }
  return last;
}

/** Title of a node, or the ID when it is unknown. */
export function titleOf(snapshot: Snapshot, id: Id | null | undefined): string {
  if (!id) return '';
  return snapshot.byId[id]?.title ?? id;
}
