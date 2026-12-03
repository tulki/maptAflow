/**
 * What a node looks like and what it is in the interface (docs/design/v3,
 * simplified UI): two kinds below a goal — «пункт» (circle) and «результат»
 * (diamond). Steps, habits, folders and links of older files are shown as
 * пункты. A пункт has no status on screen; a result is open, done or
 * failed. One source for the map and the list. Pure; tested in Node.
 */
import type { Id, Node, Snapshot } from '../../core/model';
import { occurrences } from '../../core/progress';
import { goalOf } from '../../core/tree';
import { strings } from '../strings';
import type { DayMark } from '../days/days';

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
 * Open — outline; day — marked on the day shown (indigo outline with a dot);
 * done — a result counted at least once, filled with a check; failed —
 * sienna with a dash.
 */
export type GlyphState = 'open' | 'day' | 'done' | 'failed';

/** Results and the goal are set in Literata; пункты in Golos. */
export type Face = 'count' | 'text';

export interface Glyph {
  shape: GlyphShape;
  state: GlyphState;
}

/**
 * A пункт is always neutral; a result shows counted or failed (an old
 * «передумал» is shown as open). `counted` — the result happened at least
 * once (`isCounted`); an old «Готово» is counted too. «Не вышло» wins over
 * counted; `day` wins only over the open state.
 */
export function glyphOf(node: Node, day = false, counted = false): Glyph {
  if (kindOf(node) !== 'result' || node.type === 'link') {
    return { shape: 'circle', state: day ? 'day' : 'open' };
  }
  if (node.status === 'failed') return { shape: 'diamond', state: 'failed' };
  if (node.status === 'done' || counted) return { shape: 'diamond', state: 'done' };
  return { shape: 'diamond', state: day ? 'day' : 'open' };
}

/** Has the result happened at least once: approaches, or an old «Готово» (SPEC 9)? */
export function isCounted(snapshot: Snapshot, id: Id): boolean {
  const node = snapshot.byId[id];
  return node?.type === 'leading' && occurrences(snapshot, node) > 0;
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
 * The short line under (map) or beside (list) a node's title: the day's marks
 * in day view («×2 · first line of the note»); else a failed result's reason,
 * or its share of the counter («+3 к цели») when the goal counts.
 */
export function metaOf(snapshot: Snapshot, id: Id, day?: DayMark): MetaLine | undefined {
  const node = snapshot.byId[id];
  if (!node) return undefined;
  if (day) return { text: strings.look.day(day.count, day.text), tone: 'accent' };
  if (node.type !== 'leading') return undefined;
  if (node.status === 'failed') {
    return { text: strings.look.failed(node.reason ?? ''), tone: 'signal' };
  }
  if (hasCounter(snapshot, id))
    return { text: strings.look.counts(node.weight ?? 1), tone: 'plain' };
  return undefined;
}

/** For screen readers: what a glyph that is only a picture says. */
export function glyphWords(glyph: Glyph): string | undefined {
  if (glyph.state === 'done') return strings.look.status.done;
  if (glyph.state === 'failed') return strings.look.status.failed;
  return undefined;
}
