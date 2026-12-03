import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { markId } from '../core/ids';
import type { Id, MaptaEvent, Snapshot } from '../core/model';
import { NOON_2026_11_30 } from '../core/test-utils';
import { MaptaFormatError } from '../format/mapta';
import { IndexedDbStorage } from '../storage/indexeddb';
import type { StoragePort } from '../storage/port';
import { createApp, type App } from './index';

let n = 0;
const storageFor = (name: string) =>
  new IndexedDbStorage({ name, dexie: { indexedDB, IDBKeyRange } });

async function start(options: { name?: string; channel?: string; storage?: StoragePort } = {}) {
  const name = options.name ?? `app-${++n}`;
  let clock = NOON_2026_11_30;
  const app = createRoot(() =>
    createApp({
      storage: options.storage ?? storageFor(name),
      now: () => (clock += 1000),
      offsetMinutes: () => 300,
      channelName: options.channel ?? `test-${name}`,
      persist: false,
    }),
  );
  await app.ready;
  return { app, name };
}

const created = (events: MaptaEvent[]): Id => events[0]!.target;
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};

async function goalWithStep(app: App) {
  const g = created(
    ok(await app.commands.createGoal({ title: 'Книги', target: 2, criterion: 'Прочитал' })).events,
  );
  const folder = created(
    ok(await app.commands.createNode({ parent: g, type: 'note', title: 'Папка' })).events,
  );
  const r = created(
    ok(await app.commands.createNode({ parent: folder, type: 'repeat', title: 'Чтение' })).events,
  );
  return { g, folder, r };
}

describe('app commands', () => {
  it('apply events, persist them and keep derived state', async () => {
    const { app, name } = await start();
    expect(app.store.ready()).toBe(true);
    const { g, r } = await goalWithStep(app);
    ok(await app.commands.markDone(r));
    expect(app.store.goals().map((x) => x.id)).toEqual([g]);
    expect(app.store.progress(g)).toBe(0);
    expect(app.store.snapshot().marks[markId(r, '2026-11-30')]?.entries).toHaveLength(1);
    expect(app.unsaved()).toBe(0);

    const reloaded = await storageFor(name).load();
    expect(reloaded.events).toEqual(app.store.events());
    expect(reloaded.snapshot.byId).toEqual(app.store.snapshot().byId);
    app.dispose();
  });

  it('return the rule error and change nothing when refused', async () => {
    const { app } = await start();
    const before = app.store.events();
    const result = await app.commands.createGoal({ title: '', target: 1, criterion: 'c' });
    expect(result).toMatchObject({ ok: false, error: { code: 'emptyTitle' } });
    expect(app.store.events()).toBe(before);
    expect(
      ok(
        await app.commands.exec(() => ({
          ok: true,
          events: [],
          clock: app.store.clock(),
          consequences: [],
        })),
      ).events,
    ).toEqual([]);
    app.dispose();
  });

  it('turn consequences into notices', async () => {
    const { app } = await start();
    const { g, folder, r } = await goalWithStep(app);
    ok(await app.commands.close(folder, 'dropped', 'не сейчас'));
    expect(app.notices.list()).toEqual([
      expect.objectContaining({ kind: 'closedAlong', node: folder, open: [r], canMoveUp: true }),
    ]);
    ok(await app.commands.createNode({ parent: folder, type: 'task', title: 'Новый' }));
    expect(app.notices.list()[1]).toMatchObject({ kind: 'reopened', nodes: [folder] });
    app.notices.dismiss(app.notices.list()[0]!.id);
    expect(app.notices.list()).toHaveLength(1);
    expect(g).toBeDefined();
    app.dispose();
  });

  it('keep data in memory when saving fails, and save it on retry (TZ §9)', async () => {
    const real = storageFor(`app-${++n}`);
    let failing = true;
    const flaky: StoragePort = {
      load: () => real.load(),
      append: (events: MaptaEvent[], snapshot: Snapshot) =>
        failing ? Promise.reject(new Error('QuotaExceededError')) : real.append(events, snapshot),
      putBlob: (id, blob) => real.putBlob(id, blob),
      getBlob: (id) => real.getBlob(id),
      manifest: (create) => real.manifest(create),
      wipe: () => real.wipe(),
    };
    const { app } = await start({ storage: flaky });
    await goalWithStep(app);
    expect(app.unsaved()).toBe(3);
    expect(app.notices.list()).toEqual([
      expect.objectContaining({ kind: 'saveFailed', message: 'QuotaExceededError' }),
    ]);
    expect(app.store.goals()).toHaveLength(1);
    failing = false;
    await app.retrySave();
    expect(app.unsaved()).toBe(0);
    expect(app.notices.list()).toEqual([]);
    expect((await real.load()).events).toHaveLength(3);
    app.dispose();
  });
});

describe('tab sync (Y5)', () => {
  it('another tab reads new events from the shared database', async () => {
    const name = `app-${++n}`;
    const channel = `tabs-${name}`;
    const { app: one } = await start({ name, channel });
    const { app: two } = await start({ name, channel });
    const { g } = await goalWithStep(one);
    await vi.waitFor(() => expect(two.store.snapshot().byId[g]?.title).toBe('Книги'));
    ok(await two.commands.rename(g, 'Из второй вкладки'));
    await vi.waitFor(() => expect(one.store.snapshot().byId[g]?.title).toBe('Из второй вкладки'));
    expect(one.store.events()).toHaveLength(4);
    one.dispose();
    two.dispose();
  });
});

describe('copies', () => {
  async function phoneWithPhoto() {
    const phoneStorage = storageFor(`app-${++n}`);
    const { app: phone } = await start({ storage: phoneStorage });
    const { g, r } = await goalWithStep(phone);
    const mark = markId(r, '2026-11-30');
    ok(await phone.commands.markDone(r));
    const entry = phone.store.snapshot().marks[mark]!.entries[0]!.id;
    const photo = created(
      ok(
        await phone.commands.attachPhoto(mark, entry, {
          media_type: 'image/jpeg',
          size: 3,
          sha256: 'a'.repeat(64),
          extension: 'jpg',
        }),
      ).events,
    );
    // The photo flow (stage M6) stores the compressed blob under the attachment id.
    await phoneStorage.putBlob(
      photo,
      new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
    );
    return { phone, g, photo };
  }

  it('save a copy and merge it into another workspace', async () => {
    const { phone, g, photo } = await phoneWithPhoto();
    const { app: laptop, name } = await start();
    await laptop.commands.createGoal({ title: 'Своя цель', target: 1, criterion: 'c' });

    const blob = await phone.copies.saveCopy();
    expect(blob.type).toBe('application/vnd.mapta+zip');
    expect(phone.copies.copyFileName()).toBe('mapta-2026-11-30.mapta');

    const summary = await laptop.copies.loadCopy(new Uint8Array(await blob.arrayBuffer()));
    expect(summary).toEqual({
      added: phone.store.events().length,
      conflicts: 0,
      cycles: 0,
      violations: 0,
      removedWithNewContent: [],
      fileIssues: 0,
    });
    expect(
      laptop.store
        .goals()
        .map((x) => x.title)
        .sort(),
    ).toEqual(['Книги', 'Своя цель']);
    expect(laptop.store.snapshot().byId[g]).toEqual(phone.store.snapshot().byId[g]);
    expect(laptop.notices.list()).toEqual([expect.objectContaining({ kind: 'merged', summary })]);

    // The photo and the merged state survive a reload.
    const laptopStorage = storageFor(name);
    expect(await (await laptopStorage.getBlob(photo))?.arrayBuffer()).toEqual(
      new Uint8Array([1, 2, 3]).buffer,
    );
    const reloaded = await laptopStorage.load();
    expect(reloaded.events).toEqual(laptop.store.events());
    expect(reloaded.snapshot.byId).toEqual(laptop.store.snapshot().byId);

    // Merging the same copy again adds nothing and keeps the existing blob.
    expect((await laptop.copies.loadCopy(new Uint8Array(await blob.arrayBuffer()))).added).toBe(0);
    await expect(laptop.copies.loadCopy(new Uint8Array([1, 2, 3]))).rejects.toThrow(
      MaptaFormatError,
    );
    phone.dispose();
    laptop.dispose();
  });

  it('merge an old copy whole into a wiped database', async () => {
    const name = `app-${++n}`;
    const storage = storageFor(name);
    const { app: before } = await start({ storage });
    const { g } = await goalWithStep(before);
    const blob = await before.copies.saveCopy();
    const old = { events: before.store.events(), byId: before.store.snapshot().byId };
    before.dispose();
    await storage.wipe();

    const { app: after } = await start({ name });
    expect(after.store.events()).toEqual([]);
    const summary = await after.copies.loadCopy(new Uint8Array(await blob.arrayBuffer()));
    expect(summary.added).toBe(old.events.length);
    expect(after.store.events()).toEqual(old.events);
    expect(after.store.snapshot().byId).toEqual(old.byId);
    const reloaded = await storageFor(name).load();
    expect(reloaded.events).toEqual(old.events);
    expect(reloaded.snapshot.byId[g]?.title).toBe('Книги');
    after.dispose();
  });

  it('keep the manifest of the workspace across copies', async () => {
    const { app } = await start();
    const first = await app.copies.saveCopy();
    const second = await app.copies.saveCopy();
    const { readMapta } = await import('../format/mapta');
    const m1 = readMapta(new Uint8Array(await first.arrayBuffer())).manifest;
    const m2 = readMapta(new Uint8Array(await second.arrayBuffer())).manifest;
    expect(m1.created_at).toBe(m2.created_at);
    expect(m1.generator).toEqual({ name: 'maptAflow', version: expect.any(String) });
    app.dispose();
  });
});
