/** Hybrid logical clock (SPEC 10.2). */
import type { ClockState, Hlc, Id } from './model';

/** Clock of a fresh installation: nothing seen yet. */
export function initialClock(device: Id): ClockState {
  throw new Error('not implemented');
}

/**
 * HLC for a new event at wall-clock `nowMs`:
 * `ms = max(nowMs, seen.ms)`; `counter = 0` if `ms` grew, else `seen.counter + 1`.
 * Returns the value and the updated state.
 */
export function tick(state: ClockState, nowMs: number): { state: ClockState; hlc: Hlc } {
  throw new Error('not implemented');
}

/** Remember an HLC read from any log, so later events order after it. */
export function observe(state: ClockState, hlc: Hlc): ClockState {
  throw new Error('not implemented');
}

/** Negative if `a < b`, 0 if equal, positive if `a > b`. Text comparison is enough. */
export function compare(a: Hlc, b: Hlc): number {
  throw new Error('not implemented');
}

/** `"<13-digit ms>.<4-digit counter>"`. */
export function formatHlc(ms: number, counter: number): Hlc {
  throw new Error('not implemented');
}

export function parseHlc(hlc: Hlc): { ms: number; counter: number } {
  throw new Error('not implemented');
}

export function isHlc(value: string): boolean {
  throw new Error('not implemented');
}
