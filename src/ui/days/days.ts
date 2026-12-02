/**
 * Days are not stored: they are gathered from marks (model «День»). A node's
 * days are the marks on it and on everything below it — removed nodes
 * included, so a deleted пункт keeps its days in its goal under its own
 * title. Pure; tested in Node.
 */
import type { Entry, Id, LocalDate, Mark, Snapshot, Timestamp } from '../../core/model';
import { visibleEntries } from '../../core/state';
import { descendants } from '../../core/tree';

export interface DayLine {
  mark: Id;
  entry: Id;
  /** The node the mark is on. */
  node: Id;
  title: string;
  at: Timestamp;
  /** The person's line: the entry's note (or an older title), if any. */
  text?: string;
  /** The node itself, not something below it. */
  own: boolean;
  /** The node was deleted (it or a branch above it). */
  removed: boolean;
}

export interface DayGroup {
  date: LocalDate;
  lines: DayLine[];
}

/** The person's line of an entry: its note, else its title (older entries). */
export function entryText(entry: Entry): string | undefined {
  const text = (entry.note ?? '').trim() || (entry.title ?? '').trim();
  return text === '' ? undefined : text;
}

/** First line of an entry's text. */
export function firstLine(text: string | undefined): string | undefined {
  const line = text?.split('\n')[0]?.trim();
  return line ? line : undefined;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const liveMarks = (snapshot: Snapshot, nodeId: Id): Mark[] =>
  (snapshot.marksByNode[nodeId] ?? [])
    .map((id) => snapshot.marks[id])
    .filter((m): m is Mark => m !== undefined && !m.removed);

/** Days of a node and everything below it, newest first; lines of a day in time order. */
export function daysOf(snapshot: Snapshot, nodeId: Id): DayGroup[] {
  const root = snapshot.byId[nodeId];
  if (!root) return [];
  const nodes = [root, ...descendants(snapshot, nodeId)];
  const removedIds = new Set<Id>();
  for (const n of nodes) {
    const parentRemoved = n.parent !== null && removedIds.has(n.parent);
    if (n.removed || (n.id !== nodeId && parentRemoved)) removedIds.add(n.id);
  }
  const byDate = new Map<LocalDate, DayLine[]>();
  for (const node of nodes) {
    for (const mark of liveMarks(snapshot, node.id)) {
      for (const entry of visibleEntries(mark)) {
        const line: DayLine = {
          mark: mark.id,
          entry: entry.id,
          node: node.id,
          title: node.title,
          at: entry.at,
          own: node.id === nodeId,
          removed: removedIds.has(node.id),
        };
        const text = entryText(entry);
        if (text !== undefined) line.text = text;
        const lines = byDate.get(mark.date) ?? [];
        lines.push(line);
        byDate.set(mark.date, lines);
      }
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => cmp(b, a))
    .map(([date, lines]) => ({
      date,
      // By time, then by entry ID (UUIDv7: the order they were made).
      lines: lines.sort((a, b) => cmp(a.at, b.at) || cmp(a.entry, b.entry)),
    }));
}

/** A node's own marks of one day: «×N» and the first line of the first note. */
export interface DayMark {
  count: number;
  text?: string;
}

export function dayMark(snapshot: Snapshot, nodeId: Id, date: LocalDate): DayMark | undefined {
  const mark = liveMarks(snapshot, nodeId).find((m) => m.date === date);
  if (!mark) return undefined;
  const entries = visibleEntries(mark);
  if (entries.length === 0) return undefined;
  const result: DayMark = { count: entries.length };
  const text = entries.map((e) => firstLine(entryText(e))).find((t) => t !== undefined);
  if (text !== undefined) result.text = text;
  return result;
}

/** Every node of the snapshot with marks on `date`: for day view. */
export function marksOfDay(snapshot: Snapshot, date: LocalDate): Map<Id, DayMark> {
  const out = new Map<Id, DayMark>();
  for (const id of snapshot.marksByDate[date] ?? []) {
    const mark = snapshot.marks[id];
    if (!mark || mark.removed) continue;
    const day = dayMark(snapshot, mark.node, date);
    if (day) out.set(mark.node, day);
  }
  return out;
}
