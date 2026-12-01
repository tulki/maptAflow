/**
 * Tab sync (TZ §4.6, model Y5): tabs share one IndexedDB; after a write a tab
 * announces the new event IDs on `BroadcastChannel('mapta')`, and the other
 * tabs read the state again from storage.
 */
import type { Id } from '../core/model';

export const CHANNEL_NAME = 'mapta';

export interface TabSync {
  announce: (eventIds: Id[]) => void;
  close: () => void;
}

interface SyncMessage {
  type: 'events';
  ids: Id[];
}

/** `onRemote` runs when another tab wrote events. No-op where BroadcastChannel is missing. */
export function createTabSync(onRemote: (eventIds: Id[]) => void, name = CHANNEL_NAME): TabSync {
  if (typeof BroadcastChannel === 'undefined') return { announce() {}, close() {} };
  const channel = new BroadcastChannel(name);
  channel.onmessage = (message: MessageEvent<SyncMessage>) => {
    if (message.data?.type === 'events') onRemote(message.data.ids);
  };
  return {
    announce(ids) {
      if (ids.length > 0) channel.postMessage({ type: 'events', ids } satisfies SyncMessage);
    },
    close() {
      channel.close();
    },
  };
}
