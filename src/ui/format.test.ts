import { describe, expect, it } from 'vitest';
import { dayMonth, partOfDay, shortTime, weekdayDate } from './format';

describe('format', () => {
  it('writes the date of the Today header', () => {
    expect(weekdayDate('2026-12-01')).toBe('вторник, 1 декабря');
    expect(dayMonth('2026-12-01')).toBe('1 декабря');
  });

  it('writes the time without a leading zero', () => {
    expect(shortTime('2026-12-01T09:40:00+05:00')).toBe('9:40');
    expect(shortTime('2026-12-01T21:05:00+05:00')).toBe('21:05');
  });

  it('names the part of the day', () => {
    expect(partOfDay('2026-12-01T04:59:00+05:00')).toBe('night');
    expect(partOfDay('2026-12-01T09:40:00+05:00')).toBe('morning');
    expect(partOfDay('2026-12-01T12:00:00+05:00')).toBe('day');
    expect(partOfDay('2026-12-01T18:30:00+05:00')).toBe('evening');
    expect(partOfDay('2026-12-01T23:10:00+05:00')).toBe('night');
  });
});
