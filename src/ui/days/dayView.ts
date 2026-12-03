/**
 * The day shown (simplified UI, item 10): a date with ← → above the map and
 * the list, today by default. Always on: the glyphs of the nodes marked
 * that day are filled. View state of this visit, not data.
 */
import { createSignal } from 'solid-js';
import type { LocalDate } from '../../core/model';
import { addDays } from '../../core/time';
import { today } from '../context';
import { shortDate } from '../format';
import { strings } from '../strings';

/** A day other than today, or `null`: today, whatever the date is now. */
const [picked, setPicked] = createSignal<LocalDate | null>(null);

/** The day whose marks fill the glyphs on the map and in the list. */
export const shownDay = (): LocalDate => picked() ?? today();

/** Is the day shown today? */
export const isToday = (): boolean => shownDay() === today();

/** «сегодня» or «2 дек»: the day the panel, the list and the map act on. */
export const dayWord = (): string => (isToday() ? strings.panel.today : shortDate(shownDay()));

/** Show `date` (a click on a date in the panel). A future day cannot be shown. */
export function showDay(date: LocalDate): void {
  setPicked(date >= today() ? null : date);
}

/** ← and →: the day before or after; → stops at today. */
export function shiftDay(days: number): void {
  showDay(addDays(shownDay(), days));
}

/** «Сегодня»: back to today. */
export function showToday(): void {
  setPicked(null);
}
