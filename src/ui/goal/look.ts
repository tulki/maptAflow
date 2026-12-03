/**
 * What a node looks like and what it is in the interface (docs/design/v3,
 * simplified UI): two kinds below a goal — «пункт» (circle) and «результат»
 * (diamond). Steps, habits, folders and links of older files are shown as
 * пункты. The glyph says whether the node was marked on the day shown; a
 * result can also be failed. One source for the map and the list. Pure; tested in Node.
 */
import type { Id, LocalDate, Node, Snapshot } from '../../core/model';
import { countedEntries, occurrences } from '../../core/progress';
import { localDateOf } from '../../core/time';
import { goalOf } from '../../core/tree';
import { strings } from '../strings';
import type { DayMark } from '../days/days';
import { shortDate } from '../format';

/** goal — the root; result — `leading`; item — everything else. */
export type Kind = 'goal' | 'result' | 'item';

export function kindOf(node: Node): Kind {
  if (node.type === 'goal') return 'goal';
  if (node.type === 'leading') return 'result';
  return 'item';
}

/**
 * Does the goal count? A goal with a target above 1 shows its counter and the
 * share of each result; a goal of 1 shows no numbers of progress anywhere.
 */
export function hasCounter(snapshot: Snapshot, nodeId: Id): boolean {
  const goal = goalOf(snapshot, nodeId);
  return goal !== null && goal.target > 1;
}

/** Пункт — circle, result — diamond. */
export type GlyphShape = 'circle' | 'diamond';

/**
 * One rule for every node: the glyph answers «was it on the day shown?».
 * Marked — a mark that day, filled in indigo; failed — only «Не вышло» that
 * day, sienna with a dash; open — an outline.
 */
export type GlyphState = 'open' | 'marked' | 'failed';

/** Results and the goal are set in Literata; пункты in Golos. */
export type Face = 'count' | 'text';

export interface Glyph {
  shape: GlyphShape;
  state: GlyphState;
}

/**
 * Пункт — circle, result — diamond; filled when the node has a mark on the
 * day shown (`day`), sienna when every entry of that day is «Не вышло». No
 * status fills it for good: not an old «Готово», not an old «Не вышло».
 */
export function glyphOf(node: Node, day?: DayMark): Glyph {
  const shape: GlyphShape =
    kindOf(node) === 'result' && node.type !== 'link' ? 'diamond' : 'circle';
  if (!day) return { shape, state: 'open' };
  return { shape, state: day.missed ? 'failed' : 'marked' };
}

/** How many times a result happened (SPEC 9) and the date of the last one. */
export interface Counted {
  count: number;
  last?: LocalDate;
}

export function countedOf(snapshot: Snapshot, id: Id): Counted {
  const node = snapshot.byId[id];
  if (node?.type !== 'leading') return { count: 0 };
  const dates = countedEntries(snapshot, node).map((c) => c.date);
  // An old «Готово» without marks happened the day it was closed.
  if (node.status === 'done' && node.closed_at) dates.push(localDateOf(node.closed_at));
  const out: Counted = { count: occurrences(snapshot, node) };
  const last = dates.sort().at(-1);
  if (out.count > 0 && last) out.last = last;
  return out;
}

export function faceOf(node: Node): Face {
  return kindOf(node) === 'item' ? 'text' : 'count';
}

export interface MetaLine {
  text: string;
  /** The day's marks in the accent; a failure in sienna with a line on its left. */
  tone: 'plain' | 'accent' | 'signal';
}

/**
 * The short line under (map) or beside (list) a node's title. The glyph says
 * «was it on the day shown?»; this line says how many: «×N» when the day has
 * more than one approach, then for a result of a goal with a counter its
 * total — «засчитано 5», «засчитано 3 дек» if once, «· по +3» when the
 * weight is not 1 — in indigo; in a goal without a counter only the date
 * of the last time, «засчитано 3 дек». A result let go: «отпущено · причина» in sienna.
 */
export function metaOf(snapshot: Snapshot, id: Id, day?: DayMark): MetaLine | undefined {
  const node = snapshot.byId[id];
  if (!node) return undefined;
  const parts: string[] = [];
  if (day && day.count > 1) parts.push(strings.look.times(day.count));
  let tone: MetaLine['tone'] = 'accent';
  if (node.type === 'leading' && (node.status === 'failed' || node.status === 'dropped')) {
    // Let go for good (an older «Не вышло» too): «отпущено · причина».
    parts.push(strings.look.released(node.reason ?? ''));
    tone = 'signal';
  } else if (node.type === 'leading') {
    const { count, last } = countedOf(snapshot, id);
    const date = last && shortDate(last);
    // Without a counter no numbers: only the date of the last time.
    const total = hasCounter(snapshot, id)
      ? strings.look.counted(count, date, node.weight ?? 1)
      : date && strings.look.countedOn(date);
    if (total) parts.push(total);
  }
  return parts.length > 0 ? { text: parts.join(' · '), tone } : undefined;
}

/**
 * The words of a day with only «Не вышло» (no try happened): «не вышло», in
 * sienna, never a number. Undefined on any other day.
 */
export function missedWords(day?: DayMark): string | undefined {
  return day?.missed ? strings.look.missedDay : undefined;
}

/** For screen readers: what a glyph that is only a picture says. */
export function glyphWords(glyph: Glyph): string | undefined {
  if (glyph.state === 'marked') return strings.look.status.marked;
  if (glyph.state === 'failed') return strings.look.status.failed;
  return undefined;
}
