/** The item panel on a computer (docs/design/v2 §5). Pure; tested in Node. */
import { DEFAULT_WEIGHT, type Id, type NodeType, type Snapshot } from '../../core/model';
import { allowedStatuses, canSetType } from '../../core/rules';
import { closePreview } from '../../core/state';
import { strings } from '../strings';
import { closeOptions } from '../sheets/close';

export type EditableType = Exclude<NodeType, 'goal' | 'link'>;

export const EDITABLE_TYPES: readonly EditableType[] = ['task', 'leading', 'repeat', 'note'];

export interface TypeOption {
  type: EditableType;
  label: string;
  selected: boolean;
  /** Why it cannot be chosen, from the rules (shown as a tooltip). */
  reason?: string;
}

/** "Шаг / Результат / Привычка / Папка" with unavailable ones and their reasons. */
export function typeOptions(snapshot: Snapshot, id: Id): TypeOption[] {
  const node = snapshot.byId[id];
  if (!node || node.type === 'goal' || node.type === 'link') return [];
  return EDITABLE_TYPES.map((type) => {
    const check = canSetType(snapshot, id, type);
    const option: TypeOption = { type, label: strings.types[type], selected: node.type === type };
    if (!check.ok) option.reason = check.error.message;
    return option;
  });
}

/** Weight of a result after − or +, never below 1. */
export function stepWeight(weight: number | undefined, delta: number): number {
  return Math.max(DEFAULT_WEIGHT, (weight ?? DEFAULT_WEIGHT) + delta);
}

/**
 * The main button at the bottom of the panel: close as done at once, or open
 * the closing sheet when something inside would close along or done is not
 * allowed yet.
 */
export type DoneAction =
  | { kind: 'close'; label: string }
  | { kind: 'sheet'; label: string }
  /** A goal whose counter has not reached the target (C8). */
  | { kind: 'blocked'; label: string }
  | { kind: 'reopen' }
  | { kind: 'none' };

export function doneAction(snapshot: Snapshot, id: Id): DoneAction {
  const node = snapshot.byId[id];
  if (!node || node.type === 'link' || node.removed) return { kind: 'none' };
  if (node.status !== 'active') return { kind: 'reopen' };
  const done = closeOptions(snapshot, id).find((o) => o.status === 'done');
  if (!done || !allowedStatuses(node.type).includes('done')) return { kind: 'none' };
  if (done.disabled) return { kind: 'blocked', label: done.label };
  if (closePreview(snapshot, id).open.length > 0) {
    return { kind: 'sheet', label: done.label };
  }
  return { kind: 'close', label: done.label };
}
