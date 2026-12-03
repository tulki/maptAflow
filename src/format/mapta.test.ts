import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import * as cmd from '../core/commands';
import { markId } from '../core/ids';
import type { Manifest, Node } from '../core/model';
import { progress } from '../core/progress';
import { World } from '../core/test-utils';
import { loadFolder } from './fixtures.test';
import { MaptaFormatError, readFolder, readMapta, writeFolder, writeMapta } from './mapta';

const FIXTURES = join(__dirname, 'fixtures');
const manifest: Manifest = {
  format: 'mapta',
  version: '0.1',
  generator: { name: 'maptAflow', version: '0.2.0' },
};

function sampleWorld() {
  const w = new World();
  const g = w.goal('Прочитать 100 книг', 100);
  const war = w.add(g, 'leading', 'Война и мир');
  const pages = w.add(g, 'repeat', '10 страниц в день');
  w.run((c) => cmd.setRepeat(c, pages, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'));
  w.run((c) => cmd.markDone(c, pages, { toward: war, note: '40 страниц' }));
  w.run((c) => cmd.close(c, war, 'done'));
  w.run((c) =>
    cmd.createDoc(c, g, {
      kind: 'guide',
      title: 'Как читаю: заметки',
      body: '# Привет\n\nТекст.\n',
    }),
  );
  w.run((c) => cmd.editDayNote(c, w.today, 'Хороший день\n'));
  const entry = w.snapshot.marks[markId(pages, w.today)]!.entries[0]!.id;
  w.run((c) =>
    cmd.attachPhoto(c, markId(pages, w.today), entry, {
      media_type: 'image/jpeg',
      size: 3,
      sha256: 'a'.repeat(64),
      extension: 'jpg',
    }),
  );
  const photo = Object.keys(w.snapshot.attachments)[0]!;
  return { w, g, war, pages, photo };
}

describe('.mapta read/write', () => {
  it('round-trips through ZIP: nodes, marks, events, documents, days, photos', () => {
    const { w, g, photo } = sampleWorld();
    const bytes = writeMapta({
      manifest,
      snapshot: w.snapshot,
      events: w.events,
      blobs: { [photo]: new Uint8Array([1, 2, 3]) },
    });
    const back = readMapta(bytes);
    expect(back.issues).toEqual([]);
    expect(back.events).toEqual(w.events);
    expect(back.snapshot.byId).toEqual(w.snapshot.byId);
    expect(back.snapshot.marks).toEqual(w.snapshot.marks);
    expect(back.snapshot.docs).toEqual(w.snapshot.docs);
    expect(back.snapshot.days).toEqual(w.snapshot.days);
    expect(back.snapshot.texts).toEqual(w.snapshot.texts);
    expect(back.blobs[photo]).toEqual(new Uint8Array([1, 2, 3]));
    expect(progress(back.snapshot, g)).toBe(1);
  });

  it('keeps «Не вышло» of a day: an optional entry field, +0; files without it read as before', () => {
    const w = new World();
    const g = w.goal('Турниры', 10);
    const cup = w.add(g, 'leading', 'Турнир');
    w.run((c) => cmd.markDone(c, cup, {}));
    w.run((c) => cmd.markMissed(c, cup, { reason: 'проиграл' }));
    const back = readMapta(
      writeMapta({ manifest, snapshot: w.snapshot, events: w.events, blobs: {} }),
    );
    expect(back.issues).toEqual([]);
    const entries = back.snapshot.marks[markId(cup, w.today)]!.entries;
    expect(entries.map((e) => [e.failed ?? false, e.note])).toEqual([
      [false, undefined],
      [true, 'проиграл'],
    ]);
    // The field is written only when true: an older file has no such field.
    const files = unzipSync(
      writeMapta({ manifest, snapshot: w.snapshot, events: w.events, blobs: {} }),
    );
    const marks = JSON.parse(strFromU8(files['marks.json']!)) as {
      entries: Record<string, unknown>[];
    }[];
    expect(marks[0]!.entries[0]).not.toHaveProperty('failed');
    expect(marks[0]!.entries[1]).toHaveProperty('failed', true);
    expect(progress(back.snapshot, g)).toBe(1);
  });

  it('writes readable JSON and Markdown, deflated, with photos stored', () => {
    const { w, photo } = sampleWorld();
    const bytes = writeMapta({
      manifest,
      snapshot: w.snapshot,
      events: w.events,
      blobs: { [photo]: new Uint8Array([9]) },
    });
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual(
      expect.arrayContaining([
        'manifest.json',
        'nodes.json',
        'marks.json',
        'events.jsonl',
        'attachments.json',
      ]),
    );
    expect(strFromU8(files['nodes.json']!)).toContain('  "title": "Прочитать 100 книг"');
    const events = strFromU8(files['events.jsonl']!).trim().split('\n');
    expect(events).toHaveLength(w.events.length);
    const doc = Object.keys(files).find((p) => p.startsWith('docs/'))!;
    expect(strFromU8(files[doc]!)).toMatch(
      /^---\nid: .+\nnode: .+\nkind: guide\ntitle: "Как читаю: заметки"\n/,
    );
    expect(strFromU8(files[`days/${w.today}.md`]!)).toBe('Хороший день\n');
    // Same content, same bytes.
    expect(writeMapta({ manifest, snapshot: w.snapshot, events: w.events, blobs: {} })).toEqual(
      writeMapta({ manifest, snapshot: w.snapshot, events: w.events, blobs: {} }),
    );
  });

  it('keeps unknown fields, files of the log it does not know and extension events (SPEC 4.4)', () => {
    const read = readFolder(loadFolder(join(FIXTURES, 'valid', 'full')));
    const leading = Object.values(read.snapshot.byId).find((n) => n.type === 'leading') as Node &
      Record<string, unknown>;
    expect(leading['x-future']).toEqual({ kept: true });
    expect(leading.ext).toEqual({ 'x-otherapp': { colour: 'teal' } });
    expect((read.manifest as unknown as Record<string, unknown>)['x-future']).toBe('kept');
    const x = read.events.find((e) => e.type === 'x-otherapp.ping') as unknown as Record<
      string,
      unknown
    >;
    expect(x['x-extra']).toBe(1);

    const again = readFolder(writeFolder(read));
    expect(again.snapshot.byId).toEqual(read.snapshot.byId);
    expect(again.events).toEqual(read.events);
    expect(again.manifest).toEqual(read.manifest);
    expect(Object.values(again.snapshot.docs)[0]?.title).toBe('How I prepare: a checklist');
  });

  it('keeps snapshot objects that the log does not mention (SPEC 10.4)', () => {
    const read = readFolder(loadFolder(join(FIXTURES, 'valid', 'spec-example')));
    expect(Object.keys(read.snapshot.byId)).toHaveLength(4);
    const mark = Object.values(read.snapshot.marks)[0]!;
    expect(mark.id).toBe(markId(mark.node, mark.date));
    expect(read.snapshot.marksByToward[mark.toward!]).toEqual([mark.id]);
  });

  it('prefers the body in the file when the log names a body it does not hold', () => {
    const files = loadFolder(join(FIXTURES, 'valid', 'full'));
    const doc = Object.keys(files).find((p) => p.startsWith('docs/'))!;
    files[doc] = strToU8(strFromU8(files[doc]!).replace('two days before', 'three days before'));
    files['days/2026-11-30.md'] = strToU8('Edited elsewhere.\n');
    const read = readFolder(files);
    const d = Object.values(read.snapshot.docs)[0]!;
    expect(read.snapshot.texts[d.hash]).toContain('three days before');
    expect(read.snapshot.texts[read.snapshot.days['2026-11-30']!.hash]).toBe('Edited elsewhere.\n');
  });

  it('accepts an archive wrapped in one folder and refuses what is not a container', () => {
    const files = loadFolder(join(FIXTURES, 'valid', 'spec-example'));
    const wrapped = Object.fromEntries(Object.entries(files).map(([p, b]) => [`export/${p}`, b]));
    expect(readMapta(zipSync(wrapped)).issues).toEqual([]);
    expect(() => readMapta(new Uint8Array([1, 2, 3]))).toThrow(MaptaFormatError);
    expect(() => readMapta(zipSync({ 'a.txt': strToU8('x') }))).toThrow(MaptaFormatError);
  });

  it('marks a file of a newer MAJOR version as read-only (SPEC 5)', () => {
    const files = loadFolder(join(FIXTURES, 'valid', 'spec-example'));
    files['manifest.json'] = strToU8(JSON.stringify({ format: 'mapta', version: '1.0' }));
    expect(readFolder(files).readOnly).toBe(true);
    files['manifest.json'] = strToU8(JSON.stringify({ format: 'mapta', version: '0.9' }));
    expect(readFolder(files).readOnly).toBe(false);
  });

  it('reports documents without ids and badly named day notes', () => {
    const files = loadFolder(join(FIXTURES, 'valid', 'spec-example'));
    files['docs/x.md'] = strToU8('no front matter');
    files['days/monday.md'] = strToU8('?');
    expect(readFolder(files).issues.map((i) => i.file)).toEqual(['docs/x.md', 'days/monday.md']);
  });

  it('reads JSON written with a byte order mark', () => {
    const files = loadFolder(join(FIXTURES, 'valid', 'spec-example'));
    files['manifest.json'] = strToU8(`\uFEFF${strFromU8(files['manifest.json']!)}`);
    expect(readFolder(files).manifest.format).toBe('mapta');
  });
});
