/**
 * Day view (simplified UI, item 10): a date with ← → above the map and the
 * list. Off by default; when on, the nodes marked that day are lit. View
 * state of this visit, not data.
 */
import { createSignal } from 'solid-js';
import type { LocalDate } from '../../core/model';
import { addDays } from '../../core/time';
import { today } from '../context';

const [dayOn, setDayOn] = createSignal(false);
const [dayDate, setDayDate] = createSignal<LocalDate>(today());

export { dayDate, dayOn };

/** The date lit on the map and in the list, or `undefined` when day view is off. */
export const shownDay = (): LocalDate | undefined => (dayOn() ? dayDate() : undefined);

export function toggleDay(): void {
  setDayOn(!dayOn());
}

/** Turn day view on at `date` (a click on a date in the panel). */
export function showDay(date: LocalDate): void {
  setDayDate(date);
  setDayOn(true);
}

/** ← and →: the day before or after, day view on. */
export function shiftDay(days: number): void {
  showDay(addDays(dayDate(), days));
}
