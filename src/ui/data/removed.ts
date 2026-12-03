/**
 * «Удалённое» in «Данные и копии»: the nodes deleted by hand (`removed: true`;
 * what was under them comes back with them), newest first, with their goal,
 * the date of deletion (from the log) and how many days they had. Pure;
 * tested in Node.
 */
import type { Id, LocalDate, MaptaEvent, Snapshot } from '../../core/model';
import { localDateOf } from '../../core/time';
import { goalOf } from '../../core/tree';
import { daysOf } from '../days/days';

export interface RemovedNode {
  id: Id;
  title: string;
  /** The goal it was in; none for a goal itself. */
  goal?: string;
  /** When it was deleted, if the log knows. */
  removedOn?: LocalDate;
  /** Days with marks on it and below it. */
  days: number;
}

export function removedNodes(snapshot: Snapshot, events: readonly MaptaEvent[]): RemovedNode[] {
  const removedAt = new Map<Id, string>();
  for (const event of events) {
    if (event.type === 'node.removed') removedAt.set(event.target, event.at);
  }
  const out: (RemovedNode & { at: string })[] = [];
  for (const node of Object.values(snapshot.byId)) {
    if (!node.removed) continue;
    const at = removedAt.get(node.id) ?? '';
    const item: RemovedNode & { at: string } = {
      id: node.id,
      title: node.title,
      days: daysOf(snapshot, node.id).length,
      at,
    };
    const goal = node.type === 'goal' ? null : goalOf(snapshot, node.id);
    if (goal) item.goal = goal.title;
    if (at) item.removedOn = localDateOf(at);
    out.push(item);
  }
  return out
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .map(({ at: _at, ...item }) => item);
}
