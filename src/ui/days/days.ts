/**
 * Days are not stored: they are gathered from marks (model «День»). A node's
 * days are the marks on it and on everything below it — removed nodes
 * included, so a deleted пункт keeps its days in its goal under its own
 * title. A result's closing is read from the log: the mark that «Готово»
 * makes (model T4) is a `done` line, and «Не вышло» adds a `failed` line
 * with its reason. Pure; tested in Node.
 */
import type { Entry, Id, LocalDate, MaptaEvent, Mark, Snapshot, Timestamp } from '../../core/model';
import { visibleEntries } from '../../core/state';
import { localDateOf } from '../../core/time';
import { descendants } from '../../core/tree';
import { strings } from '../strings';

/**
 * `mark` — a mark the person made; `done` — the mark «Готово» made (T4);
 * `failed` — a result closed as «Не вышло» (no mark, from the log).
 */
export type DayLineKind = 'mark' | 'done' | 'failed';

export interface DayLine {
  kind: DayLineKind;
  /** The mark and entry of `mark` and `done` lines; `failed` lines have none. */
  mark?: Id;
  entry?: Id;
  /** The entry, or the closing event of a `failed` line: orders lines of one time. */
  id: Id;
  /** The node the mark is on. */
  node: Id;
  title: string;
  at: Timestamp;
  /** The person's line: the entry's note (or an older title); the reason of `failed`. */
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

/**
 * What a line says: the person's line; «Не вышло: причина» for a failure.
 * The mark an old «Готово» made (T4) is an approach like any other.
 */
export function lineText(line: DayLine): string | undefined {
  if (line.kind === 'failed') return strings.days.failed(line.text);
  return line.text;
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

/**
 * Days of a node and everything below it, newest first; lines of a day in
 * time order. `events` (the log) tell which marks «Готово» made and when a
 * result was closed as «Не вышло».
 */
export function daysOf(
  snapshot: Snapshot,
  nodeId: Id,
  events: readonly MaptaEvent[] = [],
): DayGroup[] {
  const root = snapshot.byId[nodeId];
  if (!root) return [];
  const nodes = [root, ...descendants(snapshot, nodeId)];
  const removedIds = new Set<Id>();
  for (const n of nodes) {
    const parentRemoved = n.parent !== null && removedIds.has(n.parent);
    if (n.removed || (n.id !== nodeId && parentRemoved)) removedIds.add(n.id);
  }
  const inScope = new Set(nodes.map((n) => n.id));
  const byDate = new Map<LocalDate, DayLine[]>();
  const push = (date: LocalDate, line: DayLine) => {
    const lines = byDate.get(date) ?? [];
    lines.push(line);
    byDate.set(date, lines);
  };
  // «Готово» writes the status and today's entry in one action, with one time.
  const doneAt = new Set<string>();
  for (const event of events) {
    if (event.type !== 'node.status' || !inScope.has(event.target)) continue;
    if (event.data.to === 'done') doneAt.add(`${event.target}|${event.at}`);
    const node = snapshot.byId[event.target];
    if (event.data.to === 'failed' && node?.type === 'leading') {
      const line: DayLine = {
        kind: 'failed',
        id: event.id,
        node: node.id,
        title: node.title,
        at: event.at,
        own: node.id === nodeId,
        removed: removedIds.has(node.id),
      };
      if (event.data.reason) line.text = event.data.reason;
      push(localDateOf(event.at), line);
    }
  }
  for (const node of nodes) {
    for (const mark of liveMarks(snapshot, node.id)) {
      for (const entry of visibleEntries(mark)) {
        const text = entryText(entry);
        const t4 = doneAt.has(`${node.id}|${entry.at}`);
        const line: DayLine = {
          kind: t4 ? 'done' : 'mark',
          mark: mark.id,
          entry: entry.id,
          id: entry.id,
          node: node.id,
          title: node.title,
          at: entry.at,
          own: node.id === nodeId,
          removed: removedIds.has(node.id),
        };
        if (text !== undefined) line.text = text;
        push(mark.date, line);
      }
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => cmp(b, a))
    .map(([date, lines]) => ({
      date,
      // By time, then by ID (UUIDv7: the order they were made).
      lines: lines.sort((a, b) => cmp(a.at, b.at) || cmp(a.id, b.id)),
    }));
}

/** A пункт below the node with approaches that say nothing: its name in the day's row. */
export interface DayName {
  title: string;
  /** All its approaches that day. */
  count: number;
}

/**
 * A day as the panel shows it: one row — «3 дек · ×N» for the node's own
 * approaches (×N only when N > 1), then the names of the пункты below with
 * approaches without a line, «Растяжка ×2, Длинные по субботам» — and under
 * it only the lines that say something. An approach without a line is not
 * drawn on its own.
 */
export interface DayRow {
  date: LocalDate;
  /** The node's own approaches. */
  count: number;
  names: DayName[];
  lines: DayLine[];
}

export function dayRows(days: readonly DayGroup[]): DayRow[] {
  return days.map((day) => {
    const approaches = day.lines.filter((l) => l.kind !== 'failed');
    const below = new Map<Id, { name: DayName; silent: boolean }>();
    for (const line of approaches) {
      if (line.own) continue;
      const title = line.removed ? strings.panel.removed(line.title) : line.title;
      const item = below.get(line.node) ?? { name: { title, count: 0 }, silent: false };
      item.name.count += 1;
      if (lineText(line) === undefined) item.silent = true;
      below.set(line.node, item);
    }
    return {
      date: day.date,
      count: approaches.filter((l) => l.own).length,
      names: [...below.values()].filter((b) => b.silent).map((b) => b.name),
      lines: day.lines.filter((l) => lineText(l) !== undefined),
    };
  });
}

/** What follows the date in a day's row: « · ×2 · Растяжка ×2, Длинные по субботам». */
export function dayRowText(row: DayRow): string {
  const own = strings.panel.dayCount(row.count);
  const names = row.names.map((n) => `${n.title}${strings.panel.times(n.count)}`).join(', ');
  return names ? `${own} · ${names}` : own;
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
