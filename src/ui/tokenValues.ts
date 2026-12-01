/**
 * Reading design tokens (tokens.css) from code: the PixiJS map and timers
 * need numbers, not CSS. Parsing is pure and tested in Node; `cssReader`
 * is the browser side.
 */

/** Gives the raw value of a custom property, `''` when it is not set. */
export type TokenReader = (name: string) => string;

/** `getComputedStyle` of an element (the root by default). */
export function cssReader(el: Element = document.documentElement): TokenReader {
  const style = getComputedStyle(el);
  return (name) => style.getPropertyValue(name).trim();
}

/** Follow `var(--x)` references (a few levels), as written in tokens.css. */
export function resolve(read: TokenReader, name: string, depth = 0): string {
  const raw = read(name).trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  if (ref && depth < 5) return resolve(read, ref[1] as string, depth + 1);
  return raw;
}

/** `#0e5e52` or `#fff` → `0x0e5e52`; anything else → `fallback`. */
export function parseColor(raw: string, fallback = 0): number {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw.trim())?.[1];
  if (!hex) return fallback;
  const full = hex.length === 3 ? hex.replace(/(.)/g, '$1$1') : hex;
  return Number.parseInt(full, 16);
}

/** `14px`, `1.75px`, `0.15`, `600` → number; `300ms` → 300; `0.3s` → 300. */
export function parseNumber(raw: string, fallback = 0): number {
  const m = /^(-?\d*\.?\d+)(px|ms|s)?$/.exec(raw.trim());
  if (!m) return fallback;
  const value = Number.parseFloat(m[1] as string);
  return m[2] === 's' ? value * 1000 : value;
}

/** Milliseconds of a duration token, e.g. `--sheet-ms`. */
export function tokenMs(name: string, fallback: number, read: TokenReader = cssReader()): number {
  return parseNumber(resolve(read, name), fallback);
}
