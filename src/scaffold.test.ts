import { describe, expect, it } from 'vitest';

describe('scaffold', () => {
  it('runs tests in Node', () => {
    expect(typeof process.versions.node).toBe('string');
  });
});
