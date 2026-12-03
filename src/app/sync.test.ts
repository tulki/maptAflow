import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTabSync } from './sync';

afterEach(() => vi.unstubAllGlobals());

const tab = (log: string[]) =>
  createTabSync(
    { onEvents: (ids) => log.push(`events:${ids.join(',')}`), onReset: () => log.push('reset') },
    'sync-test',
  );

describe('tab sync', () => {
  it('delivers announced ids to other tabs only, and ignores empty batches', async () => {
    const seenA: string[] = [];
    const seenB: string[] = [];
    const a = tab(seenA);
    const b = tab(seenB);
    a.announce([]);
    a.announce(['e1', 'e2']);
    await vi.waitFor(() => expect(seenB).toEqual(['events:e1,e2']));
    expect(seenA).toEqual([]);
    a.close();
    b.close();
  });

  it('delivers reset to every other tab, not to the one that wiped', async () => {
    const seenA: string[] = [];
    const seenB: string[] = [];
    const seenC: string[] = [];
    const a = tab(seenA);
    const b = tab(seenB);
    const c = tab(seenC);
    a.announceReset();
    await vi.waitFor(() => {
      expect(seenB).toEqual(['reset']);
      expect(seenC).toEqual(['reset']);
    });
    expect(seenA).toEqual([]);
    a.close();
    b.close();
    c.close();
  });

  it('ignores unknown messages', async () => {
    const seen: string[] = [];
    const b = tab(seen);
    const raw = new BroadcastChannel('sync-test');
    raw.postMessage({ type: 'something-else' });
    raw.postMessage(null);
    raw.postMessage({ type: 'events', ids: ['x'] });
    await vi.waitFor(() => expect(seen).toEqual(['events:x']));
    raw.close();
    b.close();
  });

  it('does nothing where BroadcastChannel is missing', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const sync = createTabSync({ onEvents: () => {}, onReset: () => {} });
    expect(() => {
      sync.announce(['x']);
      sync.announceReset();
      sync.close();
    }).not.toThrow();
  });
});
