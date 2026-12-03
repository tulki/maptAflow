/**
 * The app layer (TZ §4.6): one store, commands, notices, tab sync and copies
 * over a storage port. Create inside a Solid root.
 */
import type { Id, MaptaEvent, Snapshot } from '../core/model';
import { requestPersistence } from '../storage/indexeddb';
import type { StoragePort } from '../storage/port';
import { createCommands, type AppCommands } from './commands';
import { createCopies, type Copies } from './copies';
import { createNotices, type Notices } from './notices';
import { createStore, type Store } from './store';
import { createTabSync, CHANNEL_NAME } from './sync';

export interface AppOptions {
  storage: StoragePort;
  now?: () => number;
  offsetMinutes?: (now: number) => number;
  /** BroadcastChannel name; tests use their own. */
  channelName?: string;
  /** Ask the browser to keep the data (default true). */
  persist?: boolean;
  /**
   * Start over after the storage was wiped, here or in another tab (TZ §7.9).
   * Default: reload the page.
   */
  onReset?: () => void;
}

export interface App {
  store: Store;
  notices: Notices;
  commands: AppCommands;
  copies: Copies;
  /** Resolves when the state is loaded from storage. */
  ready: Promise<void>;
  /** Write what failed to save before (the "Повторить" of the saveFailed notice). */
  retrySave: () => Promise<void>;
  /** Events written to memory but not yet to storage. */
  unsaved: () => number;
  dispose: () => void;
}

const localOffset = (now: number) => -new Date(now).getTimezoneOffset();

export function createApp(options: AppOptions): App {
  const { storage } = options;
  const now = options.now ?? Date.now;
  const offsetMinutes = options.offsetMinutes ?? localOffset;
  const store = createStore();
  const notices = createNotices();

  // Writes run one after another. Failed batches stay queued (TZ §9: data in memory is not lost).
  let pending: Array<{ events: MaptaEvent[]; snapshot: Snapshot }> = [];
  let queue: Promise<void> = Promise.resolve();

  async function flush(): Promise<void> {
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    const events = batch.flatMap((b) => b.events);
    try {
      await storage.append(events, (batch[batch.length - 1] as (typeof batch)[number]).snapshot);
      notices.dismissKind('saveFailed');
      sync.announce(events.map((e) => e.id));
    } catch (error) {
      pending = [...batch, ...pending];
      notices.dismissKind('saveFailed');
      notices.push({ kind: 'saveFailed', message: (error as Error).message });
    }
  }

  function save(events: MaptaEvent[], snapshot: Snapshot): Promise<void> {
    pending.push({ events, snapshot });
    queue = queue.then(flush);
    return queue;
  }

  function reload(): Promise<void> {
    queue = queue.then(async () => {
      // Never drop unsaved local events by reading over them.
      if (pending.length > 0) return;
      store.set(await storage.load());
    });
    return queue;
  }

  const onReset = options.onReset ?? (() => location.reload());
  const sync = createTabSync(
    { onEvents: (_ids: Id[]) => void reload(), onReset },
    options.channelName ?? CHANNEL_NAME,
  );
  const deps = { store, notices, save, now, offsetMinutes };
  const commands = createCommands(deps);
  const copies = createCopies({ ...deps, storage });

  const ready = (async () => {
    store.set(await storage.load());
    if (options.persist !== false) await requestPersistence();
  })();

  return {
    store,
    notices,
    commands,
    copies,
    ready,
    retrySave: () => {
      queue = queue.then(flush);
      return queue;
    },
    unsaved: () => pending.reduce((sum, b) => sum + b.events.length, 0),
    dispose: () => sync.close(),
  };
}

export type { AppCommands, Copies, Notices, Store };
export type { Notice, MergeSummary } from './notices';
