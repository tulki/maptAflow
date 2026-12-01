/** To-do list for a date and the next step of a goal (TZ §5, §7.7; model T). */
import { markId } from './ids';
import type { Entry, Id, LocalDate, Node, RepeatRule, Snapshot, Weekday } from './model';
import { effectiveState, visibleEntries } from './state';
import { weekdayOf } from './time';
import { children, goals } from './tree';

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

export type ParsedRepeat = { freq: 'DAILY' } | { freq: 'WEEKLY'; days: Weekday[] };

const WEEKDAYS: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Parse the RRULE subset of SPEC 6.5; `null` if not supported. */
export function parseRepeat(rule: RepeatRule): ParsedRepeat | null {
  if (rule === 'FREQ=DAILY') return { freq: 'DAILY' };
  const m = /^FREQ=WEEKLY;BYDAY=([A-Z,]+)$/.exec(rule);
  if (!m) return null;
  const days = (m[1] as string).split(',');
  if (days.some((d) => !WEEKDAYS.includes(d as Weekday))) return null;
  if (new Set(days).size !== days.length) return null;
  return { freq: 'WEEKLY', days: days as Weekday[] };
}

/** `FREQ=WEEKLY;BYDAY=…` in Monday-first order. */
export function weeklyRule(days: readonly Weekday[]): RepeatRule {
  const sorted = WEEKDAYS.filter((d) => days.includes(d));
  return `FREQ=WEEKLY;BYDAY=${sorted.join(',')}`;
}

/** The schedule falls on the date (SPEC 6.5). No schedule = never. */
export function isScheduled(rule: RepeatRule | undefined, date: LocalDate): boolean {
  if (!rule) return false;
  const parsed = parseRepeat(rule);
  if (!parsed) return false;
  return parsed.freq === 'DAILY' || parsed.days.includes(weekdayOf(date));
}

/** Tree nodes below the goal, depth-first in sibling order, skipping removed branches. */
function treeNodes(snapshot: Snapshot, goalId: Id): Node[] {
  const result: Node[] = [];
  const seen = new Set<Id>([goalId]);
  const visit = (parentId: Id) => {
    for (const child of children(snapshot, parentId)) {
      if (seen.has(child.id) || child.removed) continue;
      seen.add(child.id);
      result.push(child);
      visit(child.id);
    }
  };
  visit(goalId);
  return result;
}

function itemFor(snapshot: Snapshot, node: Node, date: LocalDate): TodoItem | null {
  const mark = snapshot.marks[markId(node.id, date)];
  const liveMark = mark && !mark.removed ? mark : undefined;
  const reasons: TodoReason[] = [];
  if (node.type === 'repeat' && isScheduled(node.repeat, date)) reasons.push('repeat');
  if (liveMark) reasons.push('planned');
  if (node.type === 'task' && node.due !== undefined && node.due <= date) reasons.push('due');
  if (reasons.length === 0) return null;

  const entries = liveMark ? visibleEntries(liveMark) : [];
  const state = effectiveState(snapshot, node.id);
  // A task ticked in the list today is done now, but stays with its tick (TZ 7.7).
  const tickedTask = node.type === 'task' && state === 'done' && entries.length > 0;
  if (state !== 'active' && !tickedTask) return null;

  const item: TodoItem = { node: node.id, reasons, entries };
  if (liveMark) item.mark = liveMark.id;
  if (node.type === 'task' && node.due !== undefined && node.due < date) item.overdue = node.due;
  return item;
}

/**
 * Tree nodes with effective state active that are due on `date`: `repeat` by
 * schedule, nodes with a planned mark for `date`, `task` with `due` ≤ `date`.
 * Grouped by goal, in goal order then tree order. A task ticked on `date`
 * stays in the list.
 */
export function todoFor(snapshot: Snapshot, date: LocalDate): TodoGroup[] {
  const groups: TodoGroup[] = [];
  for (const goal of goals(snapshot)) {
    if (effectiveState(snapshot, goal.id) !== 'active') continue;
    const items: TodoItem[] = [];
    for (const node of treeNodes(snapshot, goal.id)) {
      const item = itemFor(snapshot, node, date);
      if (item) items.push(item);
    }
    if (items.length > 0) groups.push({ goal: goal.id, items });
  }
  return groups;
}

/**
 * First open node of the tree in order that has no open children and is not a
 * `note`; on a tie, the one planned for `today` (TZ §5): if any such node has
 * a mark for `today`, the first of those wins.
 */
export function nextStep(snapshot: Snapshot, goalId: Id, today: LocalDate): Id | null {
  if (effectiveState(snapshot, goalId) !== 'active') return null;
  const candidates = treeNodes(snapshot, goalId).filter(
    (node) =>
      node.type !== 'note' &&
      node.type !== 'link' &&
      effectiveState(snapshot, node.id) === 'active' &&
      !children(snapshot, node.id).some((c) => effectiveState(snapshot, c.id) === 'active'),
  );
  const planned = candidates.find((node) => {
    const mark = snapshot.marks[markId(node.id, today)];
    return mark !== undefined && !mark.removed;
  });
  return (planned ?? candidates[0])?.id ?? null;
}
