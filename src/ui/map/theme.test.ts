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
      expect(value, key).toBeGreaterThan(0);
    }
    expect(theme.palette.accent).toBe(0x0e5e52);
    expect(theme.palette.edgeDone).toBe(theme.palette.done);
    expect(theme.metrics.zoomMs).toBe(300);
    expect(theme.fonts.heading).toContain('Manrope');
  });

  it('keeps the goal big, results noticeable and steps small', () => {
    const { metrics: m } = themeFrom(tokens());
    expect(m.fsGoal).toBeGreaterThan(m.fsResult);
    expect(m.fsResult).toBeGreaterThan(m.fsStep);
    expect(m.goalH).toBeGreaterThan(m.resultH);
    expect(m.resultH).toBeGreaterThan(m.stepH);
    expect(m.fwResult).toBeGreaterThan(m.fwStep);
  });

  it('gives the layout the same sizes as its defaults', () => {
    expect(layoutSizes(themeFrom(tokens()).metrics)).toEqual(SIZE);
  });
});
