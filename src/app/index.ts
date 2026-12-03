/**
 * The app layer (TZ §4.6): one store, commands, notices, tab sync and copies
 * over a storage port. Create inside a Solid root.
 */
import type { Id, MaptaEvent, Snapshot } from '../core/model';
import { requestPersistence } from '../storage/indexeddb';
import { StorageWipedError, type StoragePort } from '../storage/port';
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
  /**
   * «Стереть всё» (TZ §7.9): drop unsaved events, erase the storage, tell the
   * other tabs and start over (`onReset`). Not a model command: no events.
   */
  wipe: () => Promise<void>;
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

  // Set once the storage is wiped: nothing more is written before the page starts over.
  let wiped = false;

  async function flush(): Promise<void> {
    if (wiped) pending = [];
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    const events = batch.flatMap((b) => b.events);
    try {
      await storage.append(events, (batch[batch.length - 1] as (typeof batch)[number]).snapshot);
      notices.dismissKind('saveFailed');
      sync.announce(events.map((e) => e.id));
    } catch (error) {
      if (error instanceof StorageWipedError) {
        // Another tab erased everything; its reset message may still be on the way.
        wiped = true;
        pending = [];
        onReset();
        return;
      }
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
      if (wiped || pending.length > 0) return;
      store.set(await storage.load());
    });
    return queue;
  }

  function wipe(): Promise<void> {
    const run = queue.then(async () => {
      await storage.wipe();
      wiped = true;
      pending = [];
      sync.announceReset();
      onReset();
    });
    // A failed wipe must not stop the writes queued after it.
    queue = run.catch(() => {});
    return run;
  }

  const onReset = options.onReset ?? (() => location.reload());
  const sync = createTabSync(
    {
      onEvents: (_ids: Id[]) => void reload(),
      onReset: () => {
        wiped = true;
        pending = [];
        onReset();
      },
    },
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
    wipe,
    dispose: () => sync.close(),
  };
}

export type { AppCommands, Copies, Notices, Store };
export type { Notice, MergeSummary } from './notices';
