import { describe, expect, it } from 'vitest';
import { hrefOf, parseRoute } from './router';

describe('routes', () => {
  it('parses and writes back', () => {
    expect(parseRoute('#/node/abc')).toEqual({ name: 'node', id: 'abc' });
    expect(parseRoute('#/goal/abc')).toEqual({ name: 'node', id: 'abc' });
    expect(parseRoute('#/data')).toEqual({ name: 'data' });
    expect(parseRoute('#/goals')).toEqual({ name: 'today' });
    expect(parseRoute('')).toEqual({ name: 'today' });
    for (const r of [{ name: 'today' }, { name: 'node', id: 'x' }, { name: 'data' }] as const) {
      expect(parseRoute(hrefOf(r))).toEqual(r);
    }
  });
});
