import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  isLocalDate,
  isTimestamp,
  localDateAt,
  localDateOf,
  timestampAt,
  weekdayOf,
} from './time';

describe('time', () => {
  const t = Date.UTC(2026, 10, 30, 16, 40, 5); // 21:40:05 in Almaty

  it('formats a timestamp with the local offset', () => {
    expect(timestampAt(t, 300)).toBe('2026-11-30T21:40:05+05:00');
    expect(timestampAt(t, -210)).toBe('2026-11-30T13:10:05-03:30');
    expect(timestampAt(t, 0)).toBe('2026-11-30T16:40:05+00:00');
  });

  it('takes the local date as the person experienced it (SPEC 4.2)', () => {
    const run = Date.UTC(2026, 10, 30, 21, 0); // 02:00 on 1 December in Almaty
    expect(localDateAt(run, 300)).toBe('2026-12-01');
    expect(localDateAt(run, 0)).toBe('2026-11-30');
    expect(localDateOf('2026-12-01T02:00:00+05:00')).toBe('2026-12-01');
  });

  it('does date arithmetic across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(daysBetween('2026-11-28', '2026-12-02')).toBe(4);
    expect(weekdayOf('2026-11-30')).toBe('MO');
    expect(weekdayOf('2026-12-06')).toBe('SU');
  });

  it('validates dates and timestamps', () => {
    expect(isLocalDate('2026-02-28')).toBe(true);
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('2026-2-3')).toBe(false);
    expect(isTimestamp('2026-11-30T21:40:00+05:00')).toBe(true);
    expect(isTimestamp('2026-11-30T21:40:00.123Z')).toBe(true);
    expect(isTimestamp('2026-11-30T21:40:00')).toBe(false);
    expect(isTimestamp('2026-13-30T21:40:00Z')).toBe(false);
    expect(() => addDays('nope', 1)).toThrow();
  });
});
