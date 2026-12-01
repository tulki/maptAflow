import { describe, expect, it } from 'vitest';
import { compare, formatHlc, initialClock, isHlc, observe, parseHlc, tick } from './hlc';

const DEVICE = 'aaaaaaaa-0000-4000-8000-000000000001';

describe('hlc (SPEC 10.2)', () => {
  it('formats as 13-digit ms and 4-digit counter that compare as text', () => {
    expect(formatHlc(1796044293123, 0)).toBe('1796044293123.0000');
    expect(formatHlc(5, 12)).toBe('0000000000005.0012');
    expect(parseHlc('1796044293123.0042')).toEqual({ ms: 1796044293123, counter: 42 });
    expect(compare(formatHlc(9, 0), formatHlc(10, 0))).toBeLessThan(0);
    expect(compare(formatHlc(10, 1), formatHlc(10, 0))).toBeGreaterThan(0);
    expect(compare(formatHlc(10, 1), formatHlc(10, 1))).toBe(0);
    expect(isHlc('123.0')).toBe(false);
    expect(() => parseHlc('nope')).toThrow();
  });

  it('follows the wall clock when it moves forward', () => {
    let clock = initialClock(DEVICE);
    const a = tick(clock, 1000);
    expect(a.hlc).toBe(formatHlc(1000, 0));
    clock = a.state;
    expect(tick(clock, 2000).hlc).toBe(formatHlc(2000, 0));
  });

  it('counts up when the time is the same', () => {
    const a = tick(initialClock(DEVICE), 1000);
    const b = tick(a.state, 1000);
    expect(b.hlc).toBe(formatHlc(1000, 1));
  });

  it('never goes back when the clock lags behind', () => {
    const a = tick(initialClock(DEVICE), 5000);
    const b = tick(a.state, 1000);
    expect(b.hlc).toBe(formatHlc(5000, 1));
    expect(compare(b.hlc, a.hlc)).toBeGreaterThan(0);
  });

  it('orders after everything it has seen, whatever the local clock says', () => {
    const ahead = formatHlc(9_000_000, 3); // another device whose clock runs an hour ahead
    const clock = observe(initialClock(DEVICE), ahead);
    const next = tick(clock, 1000);
    expect(compare(next.hlc, ahead)).toBeGreaterThan(0);
    expect(observe(clock, formatHlc(1, 0))).toBe(clock);
  });

  it('borrows the next millisecond when the counter is exhausted', () => {
    const clock = { ...initialClock(DEVICE), ms: 1000, counter: 9999 };
    expect(tick(clock, 1000).hlc).toBe(formatHlc(1001, 0));
  });
});
