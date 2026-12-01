/**
 * Keyboard on the map (docs/design/v2 §5 «Карта», 5): arrows walk the tree,
 * Space marks. Pure; tested in Node.
 */
import type { Id, LocalDate, Snapshot } from '../../core/model';
import { liveMark } from '../today/logic';
import type { MapItem, MapLayout } from './layout';

export type Arrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const selectable = (it: MapItem | undefined) => !!it && (it.kind === 'node' || it.kind === 'goal');

/**
 * Left: the parent. Right: the first child. Up/Down: the item above or below
 * in the same column (siblings first, then cousins).
 */
export function step(layout: MapLayout, from: string, key: Arrow): string {
  const item = layout.byKey.get(from);
  if (!item) return from;
  if (key === 'ArrowLeft') return item.parent !== undefined ? item.parent : from;
  if (key === 'ArrowRight') {
    const first = (layout.kids.get(from) ?? []).find((k) => selectable(layout.byKey.get(k)));
    return first ?? from;
  }
  const column = layout.items
    .filter((it) => it.depth === item.depth && selectable(it))
    .sort((a, b) => a.y - b.y);
  const i = column.findIndex((it) => it.key === from);
  const next = column[key === 'ArrowUp' ? i - 1 : i + 1];
  return next ? next.key : from;
}

/** What Space does on a node: a step is ticked or opened again; a result or habit marks today once. */
export type SpaceAction = 'close' | 'reopen' | 'mark' | 'none';

export function spaceAction(snapshot: Snapshot, id: Id, today: LocalDate): SpaceAction {
  const node = snapshot.byId[id];
  if (!node || node.removed) return 'none';
  if (node.type === 'task') {
    if (node.status === 'active') return 'close';
    return node.status === 'done' ? 'reopen' : 'none';
  }
  if (node.type === 'repeat' || node.type === 'leading') {
    if (node.status !== 'active') return 'none';
    const mark = liveMark(snapshot, id, today);
    const marked = mark ? mark.entries.some((e) => !e.removed) : false;
    return marked ? 'none' : 'mark';
  }
  return 'none';
}
