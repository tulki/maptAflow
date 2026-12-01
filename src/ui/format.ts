/** Dates and times for the screen, from local dates and timestamps. */
import type { LocalDate, Timestamp } from '../core/model';
import { daysBetween, localDateOf } from '../core/time';
import { strings } from './strings';

const parts = (date: LocalDate) => date.split('-').map(Number) as [number, number, number];

/** `28 ноя`. */
export function shortDate(date: LocalDate): string {
  const [, month, day] = parts(date);
  return strings.dates.short(month, day);
}

/** `30 ноября, понедельник`. */
export function longDate(date: LocalDate): string {
  const [year, month, day] = parts(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${strings.dates.long(month, day)}, ${strings.dates.weekday(weekday)}`;
}

/** `сегодня`, `вчера`, `3 дня назад`, or `28 ноя`. */
export function relativeDate(date: LocalDate, today: LocalDate): string {
  const days = daysBetween(date, today);
  if (days === 0) return strings.dates.today;
  if (days === 1) return strings.dates.yesterday;
  if (days > 1 && days < 7) return strings.dates.daysAgo(days);
  return shortDate(date);
}

/** `21:40` as written in the timestamp (the person's local time then). */
export function timeOf(at: Timestamp): string {
  return strings.dates.time(at.slice(11, 13), at.slice(14, 16));
}

/** `28 ноя` for a timestamp. */
export function dateOfTimestamp(at: Timestamp): string {
  return shortDate(localDateOf(at));
}

/** `вторник, 1 декабря` (the screen shows it in capitals). */
export function weekdayDate(date: LocalDate): string {
  const [year, month, day] = parts(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${strings.dates.weekday(weekday)}, ${strings.dates.long(month, day)}`;
}

/** `вторник`. */
export function weekdayName(date: LocalDate): string {
  const [year, month, day] = parts(date);
  return strings.dates.weekday(new Date(Date.UTC(year, month - 1, day)).getUTCDay());
}

/** `1 декабря`. */
export function dayMonth(date: LocalDate): string {
  const [, month, day] = parts(date);
  return strings.dates.long(month, day);
}

/** `9:40`: local time of the timestamp without a leading zero. */
export function shortTime(at: Timestamp): string {
  return strings.dates.time(String(Number(at.slice(11, 13))), at.slice(14, 16));
}

export type PartOfDay = 'night' | 'morning' | 'day' | 'evening';

/** Night before 5, morning before 12, day before 17, evening before 23. */
export function partOfDay(at: Timestamp): PartOfDay {
  const hour = Number(at.slice(11, 13));
  if (hour < 5 || hour >= 23) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'day';
  return 'evening';
}
