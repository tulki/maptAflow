/**
 * "Добавить на сегодня" (docs/design/v2 §4): find items of every goal to plan
 * for today. Pure; tested in Node.
 */
import type { Id, LocalDate, Snapshot } from '../../core/model';
import { effectiveState } from '../../core/state';
import { nextStep } from '../../core/todo';
import { descendants, goals, pathTo } from '../../core/tree';
import { liveMark } from './logic';

export interface Found {
  id: Id;
  title: string;
  /** Goal and folders above the item: `Первый марафон › Подготовка`. */
  path: string[];
  /** Already has a mark for the date. */
  planned: boolean;
}

/** Lower case, `ё` as `е`, single spaces. */
export function normalize(text: string): string {
  return text.toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
}

function activeGoals(snapshot: Snapshot) {
  return goals(snapshot).filter((g) => effectiveState(snapshot, g.id) === 'active');
}

function found(snapshot: Snapshot, id: Id, date: LocalDate): Found {
  const path = pathTo(snapshot, id);
  return {
    id,
    title: (path[path.length - 1] as { title: string }).title,
    path: path.slice(0, -1).map((n) => n.title),
    planned: liveMark(snapshot, id, date) !== undefined,
  };
}

/** Open steps, results and habits of active goals whose title contains the query. */
export function searchItems(
  snapshot: Snapshot,
  query: string,
  date: LocalDate,
  limit = 30,
): Found[] {
  const q = normalize(query);
  if (q === '') return [];
  const result: Found[] = [];
  for (const goal of activeGoals(snapshot)) {
    for (const node of descendants(snapshot, goal.id)) {
      if (node.type === 'note' || node.type === 'link') continue;
      if (effectiveState(snapshot, node.id) !== 'active') continue;
      if (!normalize(node.title).includes(q)) continue;
      result.push(found(snapshot, node.id, date));
      if (result.length >= limit) return result;
    }
  }
  return result;
}

/** Before typing: the next step of each active goal that is not planned yet. */
export function suggestions(snapshot: Snapshot, date: LocalDate): Found[] {
  const result: Found[] = [];
  for (const goal of activeGoals(snapshot)) {
    const id = nextStep(snapshot, goal.id, date);
    if (!id) continue;
    const item = found(snapshot, id, date);
    if (!item.planned) result.push(item);
  }
  return result;
}
