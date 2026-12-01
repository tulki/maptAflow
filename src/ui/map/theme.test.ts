import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIZE } from './layout';
import { layoutSizes, themeFrom } from './theme';

/** The custom properties of tokens.css, as the browser would give them. */
function tokens(): (name: string) => string {
  const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
  const vars = new Map<string, string>();
  for (const m of css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)) {
    vars.set(m[1] as string, (m[2] as string).trim());
  }
  return (name) => vars.get(name) ?? '';
}

describe('map theme', () => {
  it('reads every colour and number of the map from tokens.css', () => {
    const theme = themeFrom(tokens());
    for (const [key, value] of Object.entries(theme.metrics)) {
      expect(Number.isFinite(value) && value >= 0, key).toBe(true);
    }
    for (const [key, value] of Object.entries(theme.palette)) {
      expect(value, key).toBeGreaterThan(0);
    }
    expect(theme.palette.accent).toBe(0x254496);
    expect(theme.metrics.zoomMs).toBe(300);
    expect(theme.fonts.count).toContain('Literata');
    expect(theme.fonts.mono).toContain('Plex Mono');
  });

  it('keeps the goal big, results noticeable and steps small', () => {
    const { metrics: m } = themeFrom(tokens());
    expect(m.fsCounter).toBeGreaterThan(m.fsResult);
    expect(m.fsResult).toBeGreaterThan(m.fsStep);
    expect(m.goalH).toBeGreaterThan(m.resultH);
    expect(m.resultH).toBeGreaterThan(m.stepH);
    expect(m.fwResult).toBeGreaterThan(m.fwStep);
  });

  it('uses at most five font sizes', () => {
    const read = tokens();
    const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
    const sizes = new Set<string>();
    for (const m of css.matchAll(/^\s*(--fs-[\w-]+):/gm)) {
      let v = read(m[1] as string);
      for (let i = 0; i < 5 && v.startsWith('var('); i++) v = read(v.slice(4, -1));
      sizes.add(v);
    }
    expect([...sizes].sort()).toEqual(['12px', '14px', '17px', '28px', '56px']);
  });

  it('gives the layout the same sizes as its defaults', () => {
    expect(layoutSizes(themeFrom(tokens()).metrics)).toEqual(SIZE);
  });
});
