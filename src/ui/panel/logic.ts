/** The panel of a goal, a result or a пункт. Pure; tested in Node. */
import { DEFAULT_WEIGHT, type Doc, type Id, type Node, type Snapshot } from '../../core/model';
import { hasLeading, progress } from '../../core/progress';
import { canSetType } from '../../core/rules';
import { hasCounter, kindOf } from '../goal/look';
import { strings } from '../strings';

/** The two kinds the switch offers and the type each one writes. */
export type PanelKind = 'item' | 'result';
const TYPE_OF = { item: 'task', result: 'leading' } as const;

export interface KindOption {
  kind: PanelKind;
  type: (typeof TYPE_OF)[PanelKind];
  label: string;
  selected: boolean;
  /** Why it cannot be chosen, from the rules (shown as a tooltip). */
  reason?: string;
}

/**
 * "Пункт / Результат". A step, habit, folder or link of an older file is a
 * пункт and stays what it is until «Результат» is chosen; «Пункт» on a result
 * makes it a step (`task`).
 */
export function kindOptions(snapshot: Snapshot, id: Id): KindOption[] {
  const node = snapshot.byId[id];
  if (!node || node.type === 'goal' || node.type === 'link') return [];
  const current = kindOf(node);
  return (['item', 'result'] as const).map((kind) => {
    const option: KindOption = {
      kind,
      type: TYPE_OF[kind],
      label: strings.panel.kinds[kind],
      selected: current === kind,
    };
    if (!option.selected) {
      const check = canSetType(snapshot, id, TYPE_OF[kind]);
      if (!check.ok) option.reason = strings.refusals[check.error.code] ?? check.error.message;
    }
    return option;
  });
}

/**
 * «Засчитывается в цель» — the one checkbox of a пункт or result in a goal
 * with a counter, in place of the kind and the switch. Checked — a result
 * (`leading`); unchecked — a пункт (`task`). `reason` — why it cannot be
 * changed now. None for a goal, a link, or a goal without a counter.
 */
export interface CountsToggle {
  checked: boolean;
  reason?: string;
}

export function countsToggle(snapshot: Snapshot, id: Id): CountsToggle | undefined {
  if (!hasCounter(snapshot, id)) return undefined;
  const options = kindOptions(snapshot, id);
  const other = options.find((o) => !o.selected);
  if (!other) return undefined;
  const toggle: CountsToggle = { checked: other.kind === 'item' };
  if (other.reason !== undefined) toggle.reason = other.reason;
  return toggle;
}

/** Weight of a result after − or +, never below 1. */
export function stepWeight(weight: number | undefined, delta: number): number {
  return Math.max(DEFAULT_WEIGHT, (weight ?? DEFAULT_WEIGHT) + delta);
}

/**
 * The closing actions at the bottom of the panel. A пункт has none. A result
 * has no «Готово»: it counts by «Засчитать сегодня»; an open one has a quiet
 * «Не вышло» (with a reason), and an old one closed «Готово» is simply
 * counted. A goal: «Пройдено» and «Отпустить» (with a reason); «Пройдено»
 * waits for the counter while the goal has results (C8). A failed result or
 * a closed goal: «Открыть снова».
 */
export type CloseActions =
  { kind: 'none' } | { kind: 'reopen' } | { kind: 'result' } | { kind: 'goal'; blocked: boolean };

export function closeActions(snapshot: Snapshot, id: Id): CloseActions {
  const node = snapshot.byId[id];
  if (!node || node.removed || node.type === 'link') return { kind: 'none' };
  const kind = kindOf(node);
  if (kind === 'item') return { kind: 'none' };
  if (kind === 'result' && node.status === 'done') return { kind: 'none' };
  if (node.status !== 'active') return { kind: 'reopen' };
  if (kind === 'result') return { kind: 'result' };
  const blocked =
    node.type === 'goal' && hasLeading(snapshot, id) && progress(snapshot, id) < node.target;
  return { kind: 'goal', blocked };
}

/**
 * The value of the folded «Заметки» row: the first line of the short note;
 * without one, how many long notes there are; else «нет».
 */
export function notesValue(node: Pick<Node, 'notes'>, long: number): string {
  const first = node.notes?.split('\n')[0]?.trim();
  if (first) return first;
  return long > 0 ? strings.notes.longCount(long) : strings.panel.notesEmpty;
}

/** The long notes (documents) of a node, oldest first; their kind is not shown. */
export function longNotesOf(docs: Record<Id, Doc>, nodeId: Id): Doc[] {
  return Object.values(docs)
    .filter((d) => d.node === nodeId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
}
