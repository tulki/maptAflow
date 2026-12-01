/**
 * Views over the log for the "Вход в цель" screen (TZ §5, §7.3) and the path
 * of a node in its panel (TZ §7.5). Facts only, no judgement (model P3).
 */
import type { Id, KnownEvent, LocalDate, MaptaEvent, Snapshot, Status, Timestamp } from './model';
import { sortEvents } from './reduce';
import { isDoneMark, visibleEntries } from './state';
import { daysBetween, localDateOf } from './time';
import { treeOf } from './tree';

/** One moment of a goal's path. */
export type Moment =
  /** The first done mark in the tree. */
  | { kind: 'firstMark'; date: LocalDate; node: Id }
  /** The longest pause between marks, and the mark after it. */
  | { kind: 'comeback'; from: LocalDate; to: LocalDate; days: number; node: Id }
  /** The last failure, with the person's reason. */
  | { kind: 'lastFailure'; at: Timestamp; node: Id; reason: string }
  /** The last "Открыть снова". */
  | { kind: 'lastReopen'; at: Timestamp; node: Id };

/**
 * Moments of the goal's path (TZ §5), chosen from the log without any scoring:
 * first done mark, longest pause between marks and the mark after it, last
 * failure with its reason, last reopening. Only those that exist, in that order.
 */
export function pathMoments(
  snapshot: Snapshot,
  events: readonly MaptaEvent[],
  goalId: Id,
): Moment[] {
  const tree = new Set(treeOf(snapshot, goalId));
  if (tree.size === 0) return [];
  const moments: Moment[] = [];

  // Done marks of the tree, by date.
  const marks = Object.values(snapshot.marks)
    .filter(
      (m) => tree.has(m.node) && !m.removed && isDoneMark(m) && !snapshot.byId[m.node]?.removed,
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const first = marks[0];
  if (first) moments.push({ kind: 'firstMark', date: first.date, node: first.node });

  let best: Extract<Moment, { kind: 'comeback' }> | undefined;
  for (let i = 1; i < marks.length; i++) {
    const prev = marks[i - 1]!;
    const next = marks[i]!;
    const days = daysBetween(prev.date, next.date);
    if (days > 1 && (!best || days > best.days)) {
      best = { kind: 'comeback', from: prev.date, to: next.date, days, node: next.node };
    }
  }
  if (best) moments.push(best);

  let failure: Extract<Moment, { kind: 'lastFailure' }> | undefined;
  let reopen: Extract<Moment, { kind: 'lastReopen' }> | undefined;
  for (const raw of sortEvents(events)) {
    const event = raw as KnownEvent;
    if (event.type !== 'node.status' || !tree.has(event.target)) continue;
    if (event.data.to === 'failed') {
      failure = {
        kind: 'lastFailure',
        at: event.at,
        node: event.target,
        reason: event.data.reason ?? '',
      };
    }
    if (event.data.to === 'active' && event.data.from !== 'active') {
      reopen = { kind: 'lastReopen', at: event.at, node: event.target };
    }
  }
  if (failure) moments.push(failure);
  if (reopen) moments.push(reopen);
  return moments;
}

/** One line of a node's path in its panel. */
export type TimelineItem =
  | { kind: 'created'; at: Timestamp; date: LocalDate }
  | { kind: 'status'; at: Timestamp; date: LocalDate; from: Status; to: Status; reason?: string }
  | { kind: 'renamed'; at: Timestamp; date: LocalDate; from: string; to: string }
  | { kind: 'moved'; at: Timestamp; date: LocalDate; to: Id | null }
  | { kind: 'type'; at: Timestamp; date: LocalDate; to: string }
  | { kind: 'removed' | 'restored'; at: Timestamp; date: LocalDate }
  /** A done mark of this node (`toward` set) or a mark that worked toward it (`from` set). */
  | { kind: 'mark'; date: LocalDate; mark: Id; entries: number; from?: Id; toward?: Id };

/**
 * The path of a node: its events and the done marks on it or toward it,
 * newest first. Marks are dated by their local date, events by `at`.
 */
export function nodeTimeline(
  snapshot: Snapshot,
  events: readonly MaptaEvent[],
  nodeId: Id,
): TimelineItem[] {
  const items: Array<TimelineItem & { sort: string }> = [];
  for (const raw of events) {
    const event = raw as KnownEvent;
    if (event.target !== nodeId) continue;
    const base = { at: event.at, date: localDateOf(event.at), sort: event.hlc };
    switch (event.type) {
      case 'node.created':
        items.push({ ...base, kind: 'created' });
        break;
      case 'node.status': {
        const item: TimelineItem & { sort: string } = {
          ...base,
          kind: 'status',
          from: event.data.from,
          to: event.data.to,
        };
        if (event.data.reason) item.reason = event.data.reason;
        items.push(item);
        break;
      }
      case 'node.updated': {
        const title = event.data.title;
        if (title)
          items.push({ ...base, kind: 'renamed', from: title[0] ?? '', to: title[1] ?? '' });
        break;
      }
      case 'node.moved':
        items.push({ ...base, kind: 'moved', to: event.data.to });
        break;
      case 'node.type':
        items.push({ ...base, kind: 'type', to: event.data.to });
        break;
      case 'node.removed':
      case 'node.restored':
        items.push({ ...base, kind: event.type === 'node.removed' ? 'removed' : 'restored' });
        break;
    }
  }
  const markIds = new Set([
    ...(snapshot.marksByNode[nodeId] ?? []),
    ...(snapshot.marksByToward[nodeId] ?? []),
  ]);
  for (const id of markIds) {
    const mark = snapshot.marks[id];
    if (!mark || mark.removed || !isDoneMark(mark)) continue;
    const item: TimelineItem & { sort: string } = {
      kind: 'mark',
      date: mark.date,
      mark: mark.id,
      entries: visibleEntries(mark).length,
      // Marks sort by their date, after the events of that day.
      sort: `${mark.date}~`,
    };
    if (mark.node === nodeId && mark.toward) item.toward = mark.toward;
    if (mark.node !== nodeId) item.from = mark.node;
    items.push(item);
  }
  const key = (item: TimelineItem & { sort: string }) =>
    item.kind === 'mark' ? item.sort : `${item.date}|${item.sort}`;
  return items
    .sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0))
    .map(({ sort: _sort, ...item }) => item as TimelineItem);
}
