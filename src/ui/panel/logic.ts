/** The panel of a goal, a result or a пункт. Pure; tested in Node. */
import { DEFAULT_WEIGHT, type Id, type Snapshot } from '../../core/model';
import { hasLeading, progress } from '../../core/progress';
import { canSetType } from '../../core/rules';
import { kindOf } from '../goal/look';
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

/** Weight of a result after − or +, never below 1. */
export function stepWeight(weight: number | undefined, delta: number): number {
  return Math.max(DEFAULT_WEIGHT, (weight ?? DEFAULT_WEIGHT) + delta);
}

/**
 * The closing buttons at the bottom of the panel. A пункт has none. A result:
 * «Готово» and «Не вышло» (with a reason). A goal: «Пройдено» and «Отпустить»
 * (with a reason); «Пройдено» waits for the counter while the goal has
 * results (C8). Anything closed: «Открыть снова».
 */
export type CloseActions =
  { kind: 'none' } | { kind: 'reopen' } | { kind: 'result' } | { kind: 'goal'; blocked: boolean };

export function closeActions(snapshot: Snapshot, id: Id): CloseActions {
  const node = snapshot.byId[id];
  if (!node || node.removed || node.type === 'link') return { kind: 'none' };
  const kind = kindOf(node);
  if (kind === 'item') return { kind: 'none' };
  if (node.status !== 'active') return { kind: 'reopen' };
  if (kind === 'result') return { kind: 'result' };
  const blocked =
    node.type === 'goal' && hasLeading(snapshot, id) && progress(snapshot, id) < node.target;
  return { kind: 'goal', blocked };
}
