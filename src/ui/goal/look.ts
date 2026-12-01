/**
 * The visual language of a node (docs/design/v3/README.md), one source for the
 * map, the list and «Сегодня»: the type gives the shape and the typeface, the
 * status gives the colour. Pure; tested in Node.
 */
import type { Id, LocalDate, Node, Snapshot } from '../../core/model';
import { children } from '../../core/tree';
import { scheduleDays } from '../describe';
import { shortDate } from '../format';
import { strings } from '../strings';
import { scheduleShort } from './tree';

/** Step — circle, result — diamond, habit — rounded square; an open folder has none. */
export type GlyphShape = 'circle' | 'diamond' | 'square' | 'none';

/**
 * Open — outline; next — outline in the accent with a dot; done — filled with
 * a check; failed — sienna with a dash; dropped — grey.
 */
export type GlyphState = 'open' | 'next' | 'done' | 'failed' | 'dropped';

/** What counts toward the goal is set in Literata; the process in Golos; folders in Golos medium, secondary ink. */
export type Face = 'count' | 'text' | 'folder';

export interface Glyph {
  shape: GlyphShape;
  state: GlyphState;
}

export function glyphOf(node: Node, next = false): Glyph {
  const status = node.type === 'link' ? 'active' : node.status;
  let shape: GlyphShape = 'circle';
  if (node.type === 'leading') shape = 'diamond';
  else if (node.type === 'repeat') shape = 'square';
  // A folder shows a glyph only once closed: its status needs a sign too.
  else if (node.type === 'note' || node.type === 'link')
    shape = status === 'active' ? 'none' : 'circle';
  if (status === 'done' || status === 'failed' || status === 'dropped')
    return { shape, state: status };
  return { shape, state: next ? 'next' : 'open' };
}

export function faceOf(node: Node): Face {
  if (node.type === 'leading' || node.type === 'goal') return 'count';
  if (node.type === 'note') return 'folder';
  return 'text';
}

export interface MetaLine {
  text: string;
  /** "далее" in the accent; a failure in sienna with a line on its left. */
  tone: 'plain' | 'accent' | 'signal';
}

/** Direct child steps and results: "1 из 2 шагов". */
function inside(snapshot: Snapshot, id: Id): { done: number; total: number } {
  const kids = children(snapshot, id).filter(
    (n) => !n.removed && (n.type === 'task' || n.type === 'leading'),
  );
  return {
    done: kids.filter((n) => n.type !== 'link' && n.status === 'done').length,
    total: kids.length,
  };
}

/** The mono line under a node's title on the map, if it has one. */
export function metaOf(snapshot: Snapshot, id: Id, next = false): MetaLine | undefined {
  const node = snapshot.byId[id];
  if (!node || node.type === 'link' || node.type === 'goal') return undefined;
  if (node.status === 'failed')
    return { text: strings.look.failed(node.reason ?? ''), tone: 'signal' };
  if (node.status === 'dropped')
    return { text: strings.look.dropped(node.reason ?? ''), tone: 'plain' };
  if (next) return { text: strings.look.next, tone: 'accent' };
  if (node.type === 'leading') {
    const head = strings.look.counts(node.weight ?? 1);
    const { done, total } = inside(snapshot, id);
    return {
      text: total > 0 ? `${head} · ${strings.look.steps(done, total)}` : head,
      tone: 'plain',
    };
  }
  if (node.type === 'repeat') {
    const days = scheduleDays(node.repeat);
    return days.length > 0 ? { text: scheduleShort(days), tone: 'plain' } : undefined;
  }
  if (node.type === 'task' && node.status === 'active' && node.due) {
    return { text: strings.list.due(shortDate(node.due)), tone: 'plain' };
  }
  return undefined;
}

/** Day name for the orbit row: `пн`. */
export function dayName(date: LocalDate): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const index = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return strings.look.days[index] ?? '';
}
