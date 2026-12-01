/**
 * Pure logic of the Today screen (docs/design/v2 §3–4): what a row shows and
 * what a tap on its circle does. No Solid, no DOM; tested in Node.
 */
import { markId } from '../../core/ids';
import type { Id, LocalDate, Node, Snapshot } from '../../core/model';
import { effectiveState } from '../../core/state';
import type { TodoItem } from '../../core/todo';
import { goalOf, treeOf } from '../../core/tree';
import { shortDate, shortTime } from '../format';
import { strings } from '../strings';
import type { UndoStep } from '../undo';

/** Circle of a row: empty, a done step, a marked day of a result or habit; folders have none. */
export type CheckState = 'open' | 'done' | 'marked' | 'none';

export function checkState(snapshot: Snapshot, item: TodoItem): CheckState {
  const node = snapshot.byId[item.node];
  if (!node || node.type === 'note' || node.type === 'link' || node.type === 'goal') return 'none';
  if (item.entries.length === 0) return 'open';
  return node.type === 'task' ? 'done' : 'marked';
}

/**
 * One action, one tap (rule 1): a step is ticked and a second tap takes the
 * tick back; a result or habit marks the day once, a second tap the same day
 * adds nothing.
 */
export type TapAction = 'tick' | 'untick' | 'none';

export function tapAction(snapshot: Snapshot, item: TodoItem): TapAction {
  switch (checkState(snapshot, item)) {
    case 'open':
      return 'tick';
    case 'done':
      return 'untick';
    default:
      return 'none';
  }
}

/** Commands that take a step's tick of `date` back: hide its entries, reopen it. */
export function untickSteps(snapshot: Snapshot, item: TodoItem): UndoStep[] {
  const node = snapshot.byId[item.node];
  const steps: UndoStep[] = [];
  const mark = item.mark;
  if (mark) {
    for (const entry of item.entries) steps.push({ kind: 'removeEntry', mark, entry: entry.id });
  }
  if (node && node.type === 'task' && node.status === 'done') {
    steps.push({ kind: 'reopen', node: node.id });
  }
  return steps;
}

export type CaptionIcon = 'repeat' | 'leading';

export interface Caption {
  icon?: CaptionIcon;
  text?: string;
}

function firstLine(text: string | undefined): string | undefined {
  const line = text?.split('\n')[0]?.trim();
  return line ? line : undefined;
}

/** The one line under a row's title (rule 3): type, what it served, a note or a time. */
export function rowCaption(snapshot: Snapshot, item: TodoItem, date: LocalDate): Caption {
  const node = snapshot.byId[item.node];
  if (!node) return {};
  const last = item.entries[item.entries.length - 1];
  if (node.type === 'task') {
    if (last) return { text: strings.today.doneAt(shortTime(last.at)) };
    if (item.overdue) return { text: strings.today.dueWas(shortDate(item.overdue)) };
    if (node.due === date) return { text: strings.today.dueToday };
    return { text: firstLine(node.notes) };
  }
  if (node.type === 'repeat' || node.type === 'leading') {
    const parts: string[] = [strings.types[node.type]];
    const mark = item.mark ? snapshot.marks[item.mark] : undefined;
    const toward = mark?.toward ? snapshot.byId[mark.toward] : undefined;
    const note = firstLine(last?.note);
    if (toward) parts.push(strings.today.toward(toward.title));
    else if (note) parts.push(note);
    else if (last) parts.push(strings.today.atTime(shortTime(last.at)));
    return { icon: node.type, text: parts.join(' · ') };
  }
  return { text: strings.types[node.type] };
}

/** Nodes of the same tree the work can serve: never the goal (T9), not itself, not hidden. */
export function towardOptions(snapshot: Snapshot, nodeId: Id): Node[] {
  const goal = goalOf(snapshot, nodeId);
  if (!goal) return [];
  return treeOf(snapshot, goal.id)
    .map((id) => snapshot.byId[id] as Node)
    .filter(
      (n) =>
        n.type !== 'goal' &&
        n.type !== 'link' &&
        n.id !== nodeId &&
        effectiveState(snapshot, n.id) !== 'removed',
    );
}

/** The live mark of (node, date), if any. */
export function liveMark(snapshot: Snapshot, nodeId: Id, date: LocalDate) {
  const mark = snapshot.marks[markId(nodeId, date)];
  return mark && !mark.removed ? mark : undefined;
}

/**
 * The first photo of the day's mark of a row, if any (attachment ID). The row
 * keeps a 56×40 place for it; drawing the picture comes with M6.
 */
export function photoOf(snapshot: Snapshot, item: TodoItem): Id | undefined {
  const mark = item.mark;
  if (!mark) return undefined;
  const entries = new Set(item.entries.map((e) => e.id));
  for (const attachment of Object.values(snapshot.attachments)) {
    const owner = attachment.owner;
    if (
      !attachment.removed &&
      attachment.media_type.startsWith('image/') &&
      'mark' in owner &&
      owner.mark === mark &&
      entries.has(owner.entry)
    ) {
      return attachment.id;
    }
  }
  return undefined;
}
