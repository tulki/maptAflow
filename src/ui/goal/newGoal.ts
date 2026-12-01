/** "Новая цель": three questions one at a time (docs/design/v2 §5). Pure; tested in Node. */
import { canCreateGoal } from '../../core/rules';

export type NewGoalStep = 0 | 1 | 2;

export interface NewGoalDraft {
  title: string;
  criterion: string;
  target: number;
  why: string;
}

export const emptyDraft = (): NewGoalDraft => ({ title: '', criterion: '', target: 1, why: '' });

/** Can the person go on from this step? */
export function canGoOn(draft: NewGoalDraft, step: NewGoalStep): boolean {
  if (step === 0) return draft.title.trim() !== '';
  if (step === 1)
    return draft.criterion.trim() !== '' && Number.isInteger(draft.target) && draft.target >= 1;
  return canCreateGoal(draft).ok;
}

/** Counter after − or +, never below 1. */
export function stepTarget(target: number, delta: number): number {
  return Math.max(1, Math.round(target) + delta);
}

/** Counter typed by hand: a whole number from 1; anything else keeps the old one. */
export function parseTarget(text: string, fallback: number): number {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 ? n : fallback;
}
