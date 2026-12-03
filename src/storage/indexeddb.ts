/**
 * IndexedDB adapter (TZ §4.5) on Dexie. Tables: events, nodes, marks, docs,
 * attachments, blobs, meta. Day notes, text bodies, the device ID and the
 * manifest live in `meta` under prefixed keys.
 *
 * The adapter remembers the snapshot it last loaded or wrote. `append` writes
 * only objects whose reference changed since then: reduce keeps untouched
 * objects as the same references, so this is exactly what the events changed.
 *
 * `wipe` clears every table in one transaction instead of deleting the
 * database: `Dexie.delete()` waits for every other open tab to close it.
 * Because a tab holding an old snapshot would write only its difference into
 * the empty tables, `append`, `putBlob` and `manifest` check that the device
 * ID it loaded is still in `meta`; after a wipe it is not, and they throw
 * `StorageWipedError`.
 */
import Dexie, { type Table } from 'dexie';
import { observe, initialClock } from '../core/hlc';
import { newId } from '../core/ids';
import type {
  Attachment,
  ClockState,
  DayNote,
  Doc,
  Id,
  Manifest,
  Mark,
  MaptaEvent,
  Node,
  Snapshot,
} from '../core/model';
import { emptySnapshot, snapshotFrom, sortEvents } from '../core/reduce';
import { StorageWipedError, type LoadedState, type StoragePort } from './port';

interface MetaRow {
  key: string;
  value: unknown;
}

interface BlobRow {
  id: string;
  blob: Blob;
}

const DEVICE_KEY = 'device';
const MANIFEST_KEY = 'manifest';
const DAY_PREFIX = 'day:';
const TEXT_PREFIX = 'text:';

class MaptaDb extends Dexie {
  events!: Table<MaptaEvent, string>;
  nodes!: Table<Node, string>;
  marks!: Table<Mark, string>;
  docs!: Table<Doc, string>;
  attachments!: Table<Attachment, string>;
  blobs!: Table<BlobRow, string>;
  meta!: Table<MetaRow, string>;

  constructor(name: string, options?: ConstructorParameters<typeof Dexie>[1]) {
    super(name, options);
    this.version(1).stores({
      events: 'id, hlc',
      nodes: 'id',
      marks: 'id',
      docs: 'id',
      attachments: 'id',
      blobs: 'id',
      meta: 'key',
    });
  }
}

/** Entries of `next` whose value is not the same reference as in `prev`. */
function changed<T>(prev: Record<string, T>, next: Record<string, T>): T[] {
  const result: T[] = [];
  for (const [key, value] of Object.entries(next)) if (prev[key] !== value) result.push(value);
  return result;
}

/** Keys present in `prev` and gone from `next`. */
function gone(prev: Record<string, unknown>, next: Record<string, unknown>): string[] {
  return Object.keys(prev).filter((key) => !(key in next));
}

export interface IndexedDbOptions {
  /** Database name; one per workspace. */
  name?: string;
  /** For tests: `indexedDB` and `IDBKeyRange` implementations (e.g. fake-indexeddb). */
  dexie?: ConstructorParameters<typeof Dexie>[1];
}

export class IndexedDbStorage implements StoragePort {
  private readonly db: MaptaDb;
  private last: Snapshot = emptySnapshot();
  /** The device ID read by the last `load`; gone from `meta` once the storage is wiped. */
  private device: Id | undefined;

  constructor(options: IndexedDbOptions = {}) {
    this.db = new MaptaDb(options.name ?? 'mapta', options.dexie);
  }

  async load(): Promise<LoadedState> {
    const db = this.db;
    return db.transaction(
      'rw',
      [db.events, db.nodes, db.marks, db.docs, db.attachments, db.meta],
      async () => {
        const [events, nodes, marks, docs, attachments, meta] = await Promise.all([
          db.events.toArray(),
          db.nodes.toArray(),
          db.marks.toArray(),
          db.docs.toArray(),
          db.attachments.toArray(),
          db.meta.toArray(),
        ]);
        const days: DayNote[] = [];
        const texts: Record<string, string> = {};
        let device: Id | undefined;
        for (const row of meta) {
          if (row.key === DEVICE_KEY) device = row.value as Id;
          else if (row.key.startsWith(DAY_PREFIX)) days.push(row.value as DayNote);
          else if (row.key.startsWith(TEXT_PREFIX))
            texts[row.key.slice(TEXT_PREFIX.length)] = row.value as string;
        }
        if (!device) {
          device = newId();
          await db.meta.put({ key: DEVICE_KEY, value: device });
        }
        const sorted = sortEvents(events);
        let clock: ClockState = initialClock(device);
        for (const event of sorted) clock = observe(clock, event.hlc);
        const snapshot = snapshotFrom({ nodes, marks, docs, attachments, days, texts, events });
        this.last = snapshot;
        this.device = device;
        return { snapshot, events: sorted, clock };
      },
    );
  }

  async append(events: MaptaEvent[], snapshot: Snapshot): Promise<void> {
    const db = this.db;
    const prev = this.last;
    const prevDays: Record<string, DayNote> = prev.days;
    await db.transaction(
      'rw',
      [db.events, db.nodes, db.marks, db.docs, db.attachments, db.meta],
      async () => {
        await this.checkNotWiped();
        await db.events.bulkPut(events);
        await db.nodes.bulkPut(changed(prev.byId, snapshot.byId));
        await db.marks.bulkPut(changed(prev.marks, snapshot.marks));
        await db.docs.bulkPut(changed(prev.docs, snapshot.docs));
        await db.attachments.bulkPut(changed(prev.attachments, snapshot.attachments));
        const meta: MetaRow[] = [
          ...changed(prevDays, snapshot.days).map((day) => ({
            key: `${DAY_PREFIX}${day.date}`,
            value: day,
          })),
          ...Object.entries(snapshot.texts)
            .filter(([hash]) => !(hash in prev.texts))
            .map(([hash, text]) => ({ key: `${TEXT_PREFIX}${hash}`, value: text })),
        ];
        await db.meta.bulkPut(meta);
        // Objects are never deleted by commands; this only happens when a whole state is replaced.
        await db.nodes.bulkDelete(gone(prev.byId, snapshot.byId));
        await db.marks.bulkDelete(gone(prev.marks, snapshot.marks));
      },
    );
    this.last = snapshot;
  }

  /**
   * Inside a transaction over `meta`: throw `StorageWipedError` when the device
   * ID read by the last `load` is gone, i.e. another tab wiped the storage.
   */
  private async checkNotWiped(): Promise<void> {
    if (this.device === undefined) return;
    const row = await this.db.meta.get(DEVICE_KEY);
    if (row?.value !== this.device) throw new StorageWipedError();
  }

  async putBlob(id: string, blob: Blob): Promise<void> {
    const db = this.db;
    await db.transaction('rw', [db.blobs, db.meta], async () => {
      await this.checkNotWiped();
      await db.blobs.put({ id, blob });
    });
  }

  async getBlob(id: string): Promise<Blob | undefined> {
    return (await this.db.blobs.get(id))?.blob;
  }

  /** Manifest of this workspace, created on first use. */
  async manifest(create: () => Manifest): Promise<Manifest> {
    const db = this.db;
    return db.transaction('rw', db.meta, async () => {
      await this.checkNotWiped();
      const row = await db.meta.get(MANIFEST_KEY);
      if (row) return row.value as Manifest;
      const manifest = create();
      await db.meta.put({ key: MANIFEST_KEY, value: manifest });
      return manifest;
    });
  }

  async wipe(): Promise<void> {
    const db = this.db;
    const tables = [db.events, db.nodes, db.marks, db.docs, db.attachments, db.blobs, db.meta];
    await db.transaction('rw', tables, () => Promise.all(tables.map((t) => t.clear())));
    this.last = emptySnapshot();
    this.device = undefined;
  }

  close(): void {
    this.db.close();
  }
}

/** Ask the browser to keep this site's data (TZ §4.5). `false` where not supported or refused. */
export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

/** Whether the data is persisted, for the Data screen. `undefined` where not supported. */
export async function isPersisted(): Promise<boolean | undefined> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return undefined;
  return navigator.storage.persisted();
}
