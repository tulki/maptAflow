/**
 * The "Список" view of a goal (docs/design/v2 §5): the tree as rows with
 * depth, done results of one parent folded into "Сделано · N", rows for
 * "+ Добавить шаг". Pure; tested in Node.
 */
import { markId } from '../../core/ids';
import type { Id, LocalDate, Node, Snapshot, Weekday } from '../../core/model';
import { effectiveState, isDoneMark } from '../../core/state';
import { addDays } from '../../core/time';
import { children, descendants } from '../../core/tree';
import { scheduleDays } from '../describe';
import { shortDate } from '../format';
import { strings } from '../strings';

export type TreeRow =
  | { kind: 'node'; id: Id; depth: number }
  | { kind: 'done'; parent: Id; depth: number; ids: Id[]; open: boolean }
  | { kind: 'add'; parent: Id; depth: number }
  | { kind: 'input'; parent: Id; depth: number };

export interface FlattenOptions {
  /** Parents whose "Сделано · N" is unfolded. */
  unfolded?: ReadonlySet<Id>;
  /** Parents that get a "+ Добавить шаг" row after their children. */
  addUnder?: ReadonlySet<Id>;
  /** The parent the inline input is open under; it takes the place of its add row. */
  inputUnder?: Id;
}

const isFoldedDone = (n: Node) => n.type === 'leading' && n.status === 'done';

/** Rows of the goal's tree below the goal (depth 0 = the goal's children). Hidden nodes are left out. */
export function flattenTree(
  snapshot: Snapshot,
  goalId: Id,
  options: FlattenOptions = {},
): TreeRow[] {
  const rows: TreeRow[] = [];
  const seen = new Set<Id>([goalId]);
  const visit = (parentId: Id, depth: number) => {
    const kids = children(snapshot, parentId).filter((n) => !n.removed && !seen.has(n.id));
    const done = kids.filter(isFoldedDone);
    const open = options.unfolded?.has(parentId) ?? false;
    for (const kid of kids) {
      if (isFoldedDone(kid) && !open) continue;
      seen.add(kid.id);
      rows.push({ kind: 'node', id: kid.id, depth });
      visit(kid.id, depth + 1);
    }
    if (done.length > 0) {
      rows.push({ kind: 'done', parent: parentId, depth, ids: done.map((n) => n.id), open });
    }
    if (options.inputUnder === parentId) rows.push({ kind: 'input', parent: parentId, depth });
    else if (options.addUnder?.has(parentId)) rows.push({ kind: 'add', parent: parentId, depth });
  };
  visit(goalId, 0);
  return rows;
}

/** Can a step be added inside? Not into a habit (a habit is always a leaf) or a link. */
export function canHoldSteps(node: Node | undefined): boolean {
  return !!node && node.type !== 'repeat' && node.type !== 'link' && !node.removed;
}

/** What the circle of a row shows (README §3). */
export type RowIcon =
  'open' | 'done' | 'failed' | 'dropped' | 'leading' | 'repeat' | 'folder' | 'goal';

export function rowIcon(snapshot: Snapshot, id: Id): RowIcon {
  const node = snapshot.byId[id];
  if (!node || node.type === 'link') return 'folder';
  if (node.type === 'goal') return 'goal';
  if (node.status === 'failed') return 'failed';
  if (node.status === 'dropped') return 'dropped';
  if (node.type === 'leading') return 'leading';
  if (node.type === 'repeat') return 'repeat';
  if (node.type === 'note') return 'folder';
  return node.status === 'done' ? 'done' : 'open';
}

/**
 * Closed together with an ancestor that lies below the root of the view (the
 * goal, or the branch entered on the map): shown muted. What is closed only
 * with the root itself, or with something above it, is drawn as usual; a
 * closed root gets its own plaque instead. The tree's top (the goal) is never
 * counted, so a view root outside the node's path behaves like the goal.
 */
export function isDimmed(snapshot: Snapshot, id: Id, viewRoot?: Id): boolean {
  if (effectiveState(snapshot, id) !== 'closedWithAncestor') return false;
  const seen = new Set<Id>([id]);
  let parentId = snapshot.byId[id]?.parent ?? null;
  let closedBelowRoot = false;
  while (parentId !== null && !seen.has(parentId)) {
    seen.add(parentId);
    if (parentId === viewRoot) return closedBelowRoot;
    const parent = snapshot.byId[parentId];
    if (!parent || parent.parent === null) break;
    if (parent.type !== 'link' && parent.status !== 'active') closedBelowRoot = true;
    parentId = parent.parent;
  }
  return closedBelowRoot;
}

const WEEK: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** `пн–пт`, `пн ср пт`, `каждый день`: runs of three or more days become a range. */
export function scheduleShort(days: readonly Weekday[]): string {
  if (days.length === 7) return strings.list.everyDay;
  const idx = WEEK.map((d, i) => (days.includes(d) ? i : -1)).filter((i) => i >= 0);
  const parts: string[] = [];
  let start = 0;
  while (start < idx.length) {
    let end = start;
    while (end + 1 < idx.length && idx[end + 1] === (idx[end] as number) + 1) end++;
    const name = (i: number) => strings.weekdays[WEEK[i] as Weekday].toLowerCase();
    if (end - start >= 2) parts.push(`${name(idx[start] as number)}–${name(idx[end] as number)}`);
    else for (let i = start; i <= end; i++) parts.push(name(idx[i] as number));
    start = end + 1;
  }
  return parts.join(' ');
}

/** Days with a done mark among the 7 days ending `today`. */
export function daysThisWeek(snapshot: Snapshot, nodeId: Id, today: LocalDate): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const mark = snapshot.marks[markId(nodeId, addDays(today, -i))];
    if (mark && !mark.removed && isDoneMark(mark)) count++;
  }
  return count;
}

/** Distinct days with a done mark on the node or anywhere below it: "Путь ветки". */
export function branchDays(snapshot: Snapshot, nodeId: Id): number {
  const ids = new Set([nodeId, ...descendants(snapshot, nodeId).map((n) => n.id)]);
  const days = new Set<LocalDate>();
  for (const mark of Object.values(snapshot.marks)) {
    if (ids.has(mark.node) && !mark.removed && isDoneMark(mark)) days.add(mark.date);
  }
  return days.size;
}

/** Direct child steps and results, done and all, for "1 из 3"; deeper ones do not count. */
function insideCount(snapshot: Snapshot, id: Id): { done: number; total: number } {
  const inside = children(snapshot, id).filter(
    (n) => !n.removed && (n.type === 'task' || n.type === 'leading'),
  );
  const done = inside.filter((n) => n.type !== 'link' && n.status === 'done').length;
  return { done, total: inside.length };
}

export interface RowMeta {
  text: string;
  /** "не получилось" lines are written in the signal colour. */
  tone?: 'signal';
}

/** The short line on the right of a row. */
export function rowMeta(snapshot: Snapshot, id: Id, today: LocalDate): RowMeta | undefined {
  const node = snapshot.byId[id];
  if (!node || node.type === 'link' || node.type === 'goal') return undefined;
  if (node.status === 'failed') {
    return { text: strings.list.failed(node.reason ?? ''), tone: 'signal' };
  }
  if (node.status === 'dropped') return { text: strings.list.dropped(node.reason ?? '') };
  if (node.type === 'leading') {
    const { done, total } = insideCount(snapshot, id);
    const head = strings.list.result(node.weight ?? 1);
    return { text: total > 0 ? `${head} · ${strings.list.ofInside(done, total)}` : head };
  }
  if (node.type === 'repeat') {
    const days = scheduleDays(node.repeat);
    const week = strings.list.week(daysThisWeek(snapshot, id, today));
    return { text: days.length > 0 ? `${scheduleShort(days)} · ${week}` : week };
  }
  const kids = children(snapshot, id).filter((n) => !n.removed).length;
  if (node.type === 'task' && node.status === 'active' && node.due) {
    return { text: strings.list.due(shortDate(node.due)) };
  }
  if (kids > 0) return { text: strings.list.steps(kids) };
  return undefined;
}
