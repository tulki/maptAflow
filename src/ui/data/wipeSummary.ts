/**
 * What «Стереть всё» takes away (TZ §7.9): the goals and the days with marks.
 * Pure; tested in Node.
 */
import type { Snapshot } from '../../core/model';
import { isDoneMark } from '../../core/state';
import { goals } from '../../core/tree';

export interface WipeSummary {
  /** Goals not deleted by hand. */
  goals: number;
  /** Local dates with at least one mark that has a visible entry. */
  days: number;
}

export function wipeSummary(snapshot: Snapshot): WipeSummary {
  const dates = new Set<string>();
  for (const mark of Object.values(snapshot.marks)) {
    if (!mark.removed && isDoneMark(mark)) dates.add(mark.date);
  }
  return { goals: goals(snapshot).filter((g) => !g.removed).length, days: dates.size };
}
