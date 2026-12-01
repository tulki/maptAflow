/**
 * Orbit of days (docs/design/v2 §5 «Карта», 4; v3): seven dots over a result
 * or habit for the last seven days, in a row with the day names. A day is lit by the node's own done marks
 * and by marks of other nodes that worked toward it. One day, one dot.
 * Pure; tested in Node.
 */
import type { Id, LocalDate, Snapshot } from '../../core/model';
import { isDoneMark, visibleEntries } from '../../core/state';
import { addDays } from '../../core/time';
import type { MapItem } from './layout';

export const ORBIT_DAYS = 7;

export interface OrbitSource {
  /** The node whose mark it is. */
  node: Id;
  /** Set when the mark came through `toward` (another node worked toward this one). */
  via?: Id;
  mark: Id;
}

export interface OrbitDay {
  date: LocalDate;
  lit: boolean;
  sources: OrbitSource[];
  /** First note written that day, if any. */
  note?: string;
  /** First photo of that day, if any (attachment ID). */
  photo?: Id;
}

/** Marks that worked toward each node, built once per snapshot. */
export function towardIndex(snapshot: Snapshot): Map<Id, Id[]> {
  const index = new Map<Id, Id[]>();
  for (const mark of Object.values(snapshot.marks)) {
    if (!mark.toward) continue;
    const list = index.get(mark.toward);
    if (list) list.push(mark.id);
    else index.set(mark.toward, [mark.id]);
  }
  return index;
}

/** Photos by mark, built once per snapshot. */
export function photoIndex(snapshot: Snapshot): Map<Id, Id[]> {
  const index = new Map<Id, Id[]>();
  for (const a of Object.values(snapshot.attachments)) {
    if (a.removed || !('mark' in a.owner)) continue;
    const list = index.get(a.owner.mark);
    if (list) list.push(a.id);
    else index.set(a.owner.mark, [a.id]);
  }
  return index;
}

/** The last `days` days ending `today`, oldest first. */
export function orbitFor(
  snapshot: Snapshot,
  nodeId: Id,
  today: LocalDate,
  indexes: { toward?: Map<Id, Id[]>; photos?: Map<Id, Id[]> } = {},
  days = ORBIT_DAYS,
): OrbitDay[] {
  const toward = indexes.toward ?? towardIndex(snapshot);
  const photos = indexes.photos ?? photoIndex(snapshot);
  const first = addDays(today, -(days - 1));
  const byDate = new Map<LocalDate, OrbitSource[]>();
  const add = (markId: Id, via: boolean) => {
    const mark = snapshot.marks[markId];
    if (!mark || mark.removed || !isDoneMark(mark)) return;
    if (mark.date < first || mark.date > today) return;
    if (snapshot.byId[mark.node]?.removed) return;
    const source: OrbitSource = { node: mark.node, mark: mark.id };
    if (via) source.via = mark.node;
    const list = byDate.get(mark.date);
    if (list) list.push(source);
    else byDate.set(mark.date, [source]);
  };
  for (const id of snapshot.marksByNode[nodeId] ?? []) add(id, false);
  for (const id of toward.get(nodeId) ?? []) {
    if (snapshot.marks[id]?.node !== nodeId) add(id, true);
  }

  const result: OrbitDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(first, i);
    const sources = byDate.get(date) ?? [];
    const day: OrbitDay = { date, lit: sources.length > 0, sources };
    for (const s of sources) {
      const mark = snapshot.marks[s.mark];
      const note = mark ? visibleEntries(mark).find((e) => e.note)?.note : undefined;
      if (note && day.note === undefined) day.note = note;
      const photo = photos.get(s.mark)?.[0];
      if (photo && day.photo === undefined) day.photo = photo;
    }
    result.push(day);
  }
  return result;
}

export interface Dot {
  x: number;
  y: number;
}

/**
 * Geometry of the row of days (docs/design/v3): dot radius, distance between
 * dots, how far over the node the row sits, and where it starts (in line with
 * the title, after the glyph). The day names are written above the dots.
 */
export const DOT = { r: 3.5, step: 20, lift: 9, indent: 30 } as const;

/** Centres of the dots: a row over the node's title, oldest on the left. */
export function orbitDots(item: Pick<MapItem, 'x' | 'y' | 'w'>, days = ORBIT_DAYS): Dot[] {
  const dots: Dot[] = [];
  for (let i = 0; i < days; i++) {
    dots.push({ x: item.x + DOT.indent + DOT.r + i * DOT.step, y: item.y - DOT.lift });
  }
  return dots;
}

/** The dot under a world point, by index. */
export function dotAt(dots: readonly Dot[], x: number, y: number, slop = 4): number {
  return dots.findIndex((d) => Math.hypot(d.x - x, d.y - y) <= DOT.r + slop);
}
