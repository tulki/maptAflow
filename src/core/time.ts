/**
 * Local time helpers. Pure: the caller passes the wall clock and the UTC offset.
 * `offsetMinutes` is minutes east of UTC (Almaty = +300), i.e. `-Date#getTimezoneOffset()`.
 */
import type { LocalDate, Timestamp, Weekday } from './model';

/** RFC 3339 timestamp with offset, seconds precision: `2026-11-30T21:40:00+05:00`. */
export function timestampAt(nowMs: number, offsetMinutes: number): Timestamp {
  throw new Error('not implemented');
}

/** Local calendar date at that moment (SPEC 4.2). */
export function localDateAt(nowMs: number, offsetMinutes: number): LocalDate {
  throw new Error('not implemented');
}

/** Local date of a timestamp, using the offset written in it. */
export function localDateOf(at: Timestamp): LocalDate {
  throw new Error('not implemented');
}

/** `date` plus `days` (may be negative). */
export function addDays(date: LocalDate, days: number): LocalDate {
  throw new Error('not implemented');
}

/** Whole days from `a` to `b` (`b - a`). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  throw new Error('not implemented');
}

export function weekdayOf(date: LocalDate): Weekday {
  throw new Error('not implemented');
}

/** `YYYY-MM-DD` and a real calendar date. */
export function isLocalDate(value: string): boolean {
  throw new Error('not implemented');
}

/** RFC 3339 with an explicit offset or `Z`. */
export function isTimestamp(value: string): boolean {
  throw new Error('not implemented');
}
