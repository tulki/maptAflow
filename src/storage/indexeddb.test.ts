import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as cmd from '../core/commands';
import { markId } from '../core/ids';
import { World } from '../core/test-utils';
import { IndexedDbStorage, isPersisted, requestPersistence } from './indexeddb';

let n = 0;
const open = (name = `db-${++n}`) =>
  new IndexedDbStorage({ name, dexie: { indexedDB, IDBKeyRange } });

afterEach(() => vi.unstubAllGlobals());

describe('IndexedDbStorage', () => {
  it('starts empty with a stable device id', async () => {
    const name = `db-${++n}`;
    const first = await open(name).load();
    expect(first.events).toEqual([]);
    expect(first.clock.ms).toBe(0);
    const again = await open(name).load();
    expect(again.clock.device).toBe(first.clock.device);
  });

  it('stores events and the changed objects, and loads them back', async () => {
    const name = `db-${++n}`;
    const storage = open(name);
    await storage.load();
    const w = new World();
    const g = w.goal('Цель');
    const r = w.add(g, 'repeat', 'Бег');
    w.run((c) => cmd.markDone(c, r));
    w.run((c) => cmd.createDoc(c, g, { kind: 'guide', body: 'текст' }));
    w.run((c) => cmd.editDayNote(c, w.today, 'день'));
    await storage.append(w.events, w.snapshot);

    w.run((c) => cmd.rename(c, g, 'Новое'));
    const last = w.events.slice(-1);
    await storage.append(last, w.snapshot);

    const loaded = await open(name).load();
    expect(loaded.events).toEqual(w.events);
    expect(loaded.snapshot.byId).toEqual(w.snapshot.byId);
    expect(loaded.snapshot.marks).toEqual(w.snapshot.marks);
    expect(loaded.snapshot.docs).toEqual(w.snapshot.docs);
    expect(loaded.snapshot.days).toEqual(w.snapshot.days);
    expect(loaded.snapshot.texts).toEqual(w.snapshot.texts);
    expect(loaded.snapshot.childrenByParent).toEqual(w.snapshot.childrenByParent);
    expect(loaded.snapshot.marksByNode[r]).toEqual([markId(r, w.today)]);
    expect(loaded.clock.ms).toBe(w.clock.ms);
    expect(loaded.clock.counter).toBe(w.clock.counter);
  });

  it('removes objects that a replaced state no longer has', async () => {
    const name = `db-${++n}`;
    const storage = open(name);
    await storage.load();
    const w = new World();
    w.goal();
    await storage.append(w.events, w.snapshot);
    const empty = { ...w.snapshot, byId: {}, childrenByParent: {} };
    await storage.append([], empty);
    expect((await open(name).load()).snapshot.byId).toEqual({});
  });

  it('keeps blobs and the manifest', async () => {
    const storage = open();
    await storage.putBlob('p', new Blob(['abc'], { type: 'image/jpeg' }));
    expect(await (await storage.getBlob('p'))?.text()).toBe('abc');
    expect(await storage.getBlob('nope')).toBeUndefined();
    const create = vi.fn(() => ({ format: 'mapta' as const, version: '0.1', title: 'Мои цели' }));
    expect((await storage.manifest(create)).title).toBe('Мои цели');
    expect((await storage.manifest(create)).title).toBe('Мои цели');
    expect(create).toHaveBeenCalledTimes(1);
    storage.close();
  });
});

describe('persistence', () => {
  it('asks the browser to persist where possible', async () => {
    vi.stubGlobal('navigator', {
      storage: { persisted: async () => false, persist: async () => true },
    });
    expect(await requestPersistence()).toBe(true);
    expect(await isPersisted()).toBe(false);
    vi.stubGlobal('navigator', {
      storage: { persisted: async () => true, persist: async () => false },
    });
    expect(await requestPersistence()).toBe(true);
    vi.stubGlobal('navigator', {});
    expect(await requestPersistence()).toBe(false);
    expect(await isPersisted()).toBeUndefined();
  });
});
