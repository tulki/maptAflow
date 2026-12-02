import { describe, expect, it } from 'vitest';
import { hrefOf, parseRoute } from './router';

describe('routes', () => {
  it('parses and writes back', () => {
    expect(parseRoute('#/node/abc')).toEqual({ name: 'node', id: 'abc' });
    expect(parseRoute('#/goal/abc')).toEqual({ name: 'goal', id: 'abc' });
    expect(parseRoute('#/data')).toEqual({ name: 'data' });
    expect(parseRoute('#/map/abc')).toEqual({ name: 'map', id: 'abc' });
    expect(parseRoute('#/map')).toEqual({ name: 'home' });
    expect(parseRoute('#/today')).toEqual({ name: 'home' });
    expect(parseRoute('#/goals')).toEqual({ name: 'home' });
    expect(parseRoute('')).toEqual({ name: 'home' });
    for (const r of [
      { name: 'home' },
      { name: 'goal', id: 'w' },
      { name: 'node', id: 'x' },
      { name: 'map', id: 'y' },
      { name: 'data' },
    ] as const) {
      expect(parseRoute(hrefOf(r))).toEqual(r);
    }
  });
});
