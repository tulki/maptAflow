/**
 * Local time helpers. Pure: the caller passes the wall clock and the UTC offset.
 * `offsetMinutes` is minutes east of UTC (Almaty = +300), i.e. `-Date#getTimezoneOffset()`.
 */
import type { LocalDate, Timestamp, Weekday } from './model';

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const WEEKDAYS: readonly Weekday[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP_RE = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function shifted(nowMs: number, offsetMinutes: number): Date {
  return new Date(nowMs + offsetMinutes * MS_PER_MINUTE);
}

function dateOf(d: Date): LocalDate {
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function offsetText(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** RFC 3339 timestamp with offset, seconds precision: `2026-11-30T21:40:00+05:00`. */
export function timestampAt(nowMs: number, offsetMinutes: number): Timestamp {
  const d = shifted(nowMs, offsetMinutes);
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  return `${dateOf(d)}T${time}${offsetText(offsetMinutes)}`;
}

/** Local calendar date at that moment (SPEC 4.2). */
export function localDateAt(nowMs: number, offsetMinutes: number): LocalDate {
  return dateOf(shifted(nowMs, offsetMinutes));
}

/** Local date of a timestamp, using the offset written in it. */
export function localDateOf(at: Timestamp): LocalDate {
  return at.slice(0, 10);
}

function utcMs(date: LocalDate): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Not a local date: ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** `date` plus `days` (may be negative). */
export function addDays(date: LocalDate, days: number): LocalDate {
  return dateOf(new Date(utcMs(date) + days * MS_PER_DAY));
}

/** Whole days from `a` to `b` (`b - a`). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((utcMs(b) - utcMs(a)) / MS_PER_DAY);
}

export function weekdayOf(date: LocalDate): Weekday {
  return WEEKDAYS[new Date(utcMs(date)).getUTCDay()] as Weekday;
}

/** `YYYY-MM-DD` and a real calendar date. */
export function isLocalDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  return dateOf(new Date(utcMs(value))) === value;
}

/** RFC 3339 with an explicit offset or `Z`. */
export function isTimestamp(value: string): boolean {
  const m = TIMESTAMP_RE.exec(value);
  return m !== null && isLocalDate(m[1] as string) && !Number.isNaN(Date.parse(value));
}
