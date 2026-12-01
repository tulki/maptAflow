import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseColor, parseNumber, resolve, tokenMs, type TokenReader } from './tokenValues';

const reader =
  (vars: Record<string, string>): TokenReader =>
  (name) =>
    vars[name] ?? '';

describe('token values', () => {
  it('parses colours', () => {
    expect(parseColor('#0e5e52')).toBe(0x0e5e52);
    expect(parseColor(' #FFF ')).toBe(0xffffff);
    expect(parseColor('rgb(1 2 3)', 7)).toBe(7);
  });

  it('parses sizes, plain numbers and durations', () => {
    expect(parseNumber('14px')).toBe(14);
    expect(parseNumber('1.75px')).toBe(1.75);
    expect(parseNumber('0.15')).toBe(0.15);
    expect(parseNumber('300ms')).toBe(300);
    expect(parseNumber('0.3s')).toBe(300);
    expect(parseNumber('auto', 5)).toBe(5);
  });

  it('follows var() references', () => {
    const read = reader({ '--a': 'var(--b)', '--b': ' var(--c) ', '--c': '#123456' });
    expect(resolve(read, '--a')).toBe('#123456');
    expect(tokenMs('--x', 240, reader({ '--x': '200ms' }))).toBe(200);
    expect(tokenMs('--missing', 240, reader({}))).toBe(240);
  });

  it('styles.css has no colour literals: they live in tokens.css', () => {
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi) ?? []).toEqual([]);
  });
});
