/**
 * Tab sync (TZ §4.6, model Y5): tabs share one IndexedDB; after a write a tab
 * announces the new event IDs on `BroadcastChannel('mapta')`, and the other
 * tabs read the state again from storage.
 *
 * After «Стереть всё» (TZ §7.9) the tab that wiped announces `reset`: every
 * other tab reloads the page instead of reading, because a tab that keeps its
 * old snapshot in memory would write only its difference into the empty
 * database on its next change.
 */
import type { Id } from '../core/model';

export const CHANNEL_NAME = 'mapta';

export interface TabSync {
  announce: (eventIds: Id[]) => void;
  /** Tell the other tabs that the storage was wiped. */
  announceReset: () => void;
  close: () => void;
}

export type SyncMessage = { type: 'events'; ids: Id[] } | { type: 'reset' };

export interface TabSyncHandlers {
  /** Another tab wrote events. */
  onEvents: (eventIds: Id[]) => void;
  /** Another tab wiped the storage. */
  onReset: () => void;
}

/** No-op where BroadcastChannel is missing. */
export function createTabSync(handlers: TabSyncHandlers, name = CHANNEL_NAME): TabSync {
  if (typeof BroadcastChannel === 'undefined')
    return { announce() {}, announceReset() {}, close() {} };
  const channel = new BroadcastChannel(name);
  channel.onmessage = (message: MessageEvent<SyncMessage>) => {
    const data = message.data;
    if (data?.type === 'events') handlers.onEvents(data.ids);
    else if (data?.type === 'reset') handlers.onReset();
  };
  return {
    announce(ids) {
      if (ids.length > 0) channel.postMessage({ type: 'events', ids } satisfies SyncMessage);
    },
    announceReset() {
      channel.postMessage({ type: 'reset' } satisfies SyncMessage);
    },
    close() {
      channel.close();
    },
  };
}
