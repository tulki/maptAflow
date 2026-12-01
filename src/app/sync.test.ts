import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTabSync } from './sync';

afterEach(() => vi.unstubAllGlobals());

describe('tab sync', () => {
  it('delivers announced ids to other tabs only, and ignores empty batches', async () => {
    const seen: string[][] = [];
    const a = createTabSync((ids) => seen.push(ids), 'sync-test');
    const b = createTabSync((ids) => seen.push(ids), 'sync-test');
    a.announce([]);
    a.announce(['e1', 'e2']);
    await vi.waitFor(() => expect(seen).toEqual([['e1', 'e2']]));
    a.close();
    b.close();
  });

  it('does nothing where BroadcastChannel is missing', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const sync = createTabSync(() => {});
    expect(() => {
      sync.announce(['x']);
      sync.close();
    }).not.toThrow();
  });
});
