/** Hybrid logical clock (SPEC 10.2). */
import type { ClockState, Hlc, Id } from './model';

const HLC_RE = /^\d{13}\.\d{4}$/;
const MAX_COUNTER = 9999;

/** Clock of a fresh installation: nothing seen yet. */
export function initialClock(device: Id): ClockState {
  return { device, ms: 0, counter: 0 };
}

/**
 * HLC for a new event at wall-clock `nowMs`:
 * `ms = max(nowMs, seen.ms)`; `counter = 0` if `ms` grew, else `seen.counter + 1`.
 * Returns the value and the updated state.
 */
export function tick(state: ClockState, nowMs: number): { state: ClockState; hlc: Hlc } {
  let ms = Math.max(Math.floor(nowMs), state.ms);
  let counter = ms > state.ms ? 0 : state.counter + 1;
  if (counter > MAX_COUNTER) {
    // The 4-digit counter is exhausted: borrow the next millisecond.
    ms += 1;
    counter = 0;
  }
  return { state: { ...state, ms, counter }, hlc: formatHlc(ms, counter) };
}

/** Remember an HLC read from any log, so later events order after it. */
export function observe(state: ClockState, hlc: Hlc): ClockState {
  const seen = parseHlc(hlc);
  if (seen.ms > state.ms || (seen.ms === state.ms && seen.counter > state.counter)) {
    return { ...state, ms: seen.ms, counter: seen.counter };
  }
  return state;
}

/** Negative if `a < b`, 0 if equal, positive if `a > b`. Text comparison is enough. */
export function compare(a: Hlc, b: Hlc): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** `"<13-digit ms>.<4-digit counter>"`. */
export function formatHlc(ms: number, counter: number): Hlc {
  return `${String(ms).padStart(13, '0')}.${String(counter).padStart(4, '0')}`;
}

export function parseHlc(hlc: Hlc): { ms: number; counter: number } {
  if (!isHlc(hlc)) throw new Error(`Not an HLC value: ${hlc}`);
  const [ms, counter] = hlc.split('.');
  return { ms: Number(ms), counter: Number(counter) };
}

export function isHlc(value: string): boolean {
  return HLC_RE.test(value);
}
