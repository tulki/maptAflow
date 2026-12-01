/** Short descriptions of nodes and goals for lists. */
import type { Id, Snapshot, Weekday } from '../core/model';
import { parseRepeat } from '../core/todo';

const WEEK: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Days of a schedule in Monday-first order; all seven for daily. */
export function scheduleDays(rule: string | undefined): Weekday[] {
  const parsed = rule ? parseRepeat(rule) : null;
  if (!parsed) return [];
  return parsed.freq === 'DAILY' ? [...WEEK] : WEEK.filter((d) => parsed.days.includes(d));
}

/** Title of a node, or the ID when it is unknown. */
export function titleOf(snapshot: Snapshot, id: Id | null | undefined): string {
  if (!id) return '';
  return snapshot.byId[id]?.title ?? id;
}
