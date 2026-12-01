/**
 * Reading and writing `.mapta` (SPEC 3): the ZIP archive and the folder form.
 * Pure: bytes in, bytes out. Browser types (Blob, File) are the app's concern.
 *
 * Unknown fields are kept (SPEC 4.4): objects are parsed as plain JSON and
 * written back as they are, so fields this reader does not know survive.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { textHash } from '../core/ids';
import {
  FORMAT_VERSION,
  type Attachment,
  type DayNote,
  type Doc,
  type Id,
  type Manifest,
  type Mark,
  type MaptaEvent,
  type Node,
  type Snapshot,
} from '../core/model';
import { replay, snapshotFrom, sortEvents } from '../core/reduce';
import { parseFrontMatter, writeFrontMatter } from './markdown';
import { validateSchema, type SchemaName } from './schema';

/** Paths inside the container, e.g. `nodes.json`, `attachments/<id>.jpg`, mapped to bytes. */
export type FolderFiles = Record<string, Uint8Array>;

export interface MaptaContent {
  manifest: Manifest;
  /** Snapshot including document and day-note bodies in `texts`. */
  snapshot: Snapshot;
  /** The full log, including event types this reader does not know (kept as they are). */
  events: MaptaEvent[];
  /** Attachment files by attachment ID. */
  blobs: Record<string, Uint8Array>;
}

/** Problem found while reading that does not stop reading. */
export interface FormatIssue {
  /** Path inside the container. */
  file: string;
  /** 1-based line for `events.jsonl`. */
  line?: number;
  message: string;
}

export interface ReadResult extends MaptaContent {
  issues: FormatIssue[];
  /** The manifest's MAJOR version is higher than this reader's: do not write the file back (SPEC 5). */
  readOnly: boolean;
}

/** The input is not a mapta container at all (not a ZIP, no manifest, wrong `format`). */
export class MaptaFormatError extends Error {
  override name = 'MaptaFormatError';
}

const MAJOR = Number(FORMAT_VERSION.split('.')[0]);

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/** Read a `.mapta` ZIP (STORE and DEFLATE entries). */
export function readMapta(data: Uint8Array): ReadResult {
  let files: FolderFiles;
  try {
    files = unzipSync(data);
  } catch (error) {
    throw new MaptaFormatError(`Not a ZIP archive: ${(error as Error).message}`);
  }
  // Archives made by hand often wrap everything in one folder; accept that too.
  return readFolder(files['manifest.json'] ? files : unwrapSingleFolder(files));
}

function unwrapSingleFolder(files: FolderFiles): FolderFiles {
  const manifests = Object.keys(files).filter((p) => /^[^/]+\/manifest\.json$/.test(p));
  if (manifests.length !== 1) return files;
  const prefix = (manifests[0] as string).slice(0, -'manifest.json'.length);
  const result: FolderFiles = {};
  for (const [path, bytes] of Object.entries(files)) {
    if (path.startsWith(prefix)) result[path.slice(prefix.length)] = bytes;
  }
  return result;
}

class Reader {
  readonly issues: FormatIssue[] = [];
  constructor(private readonly files: FolderFiles) {}

  text(path: string): string | undefined {
    const bytes = this.files[path];
    return bytes === undefined ? undefined : strFromU8(bytes).replace(/^\uFEFF/, '');
  }

  json(path: string, required: boolean): unknown {
    const text = this.text(path);
    if (text === undefined) {
      if (required) this.issues.push({ file: path, message: 'File is missing.' });
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch (error) {
      this.issues.push({ file: path, message: `Not valid JSON: ${(error as Error).message}` });
      return undefined;
    }
  }

  /** Items of a JSON array file that pass the item schema; others are reported and skipped. */
  items<T>(path: string, item: SchemaName, required: boolean): T[] {
    const value = this.json(path, required);
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      this.issues.push({ file: path, message: 'Expected an array.' });
      return [];
    }
    const result: T[] = [];
    value.forEach((obj: unknown, index) => {
      const errors = validateSchema(item, obj);
      if (errors.length === 0) result.push(obj as T);
      else
        this.issues.push({
          file: path,
          message: `[${index}]${errors[0]!.path}: ${errors[0]!.message}`,
        });
    });
    return result;
  }

  events(): MaptaEvent[] {
    const text = this.text('events.jsonl');
    if (text === undefined) {
      this.issues.push({ file: 'events.jsonl', message: 'File is missing.' });
      return [];
    }
    const events: MaptaEvent[] = [];
    text.split('\n').forEach((raw, index) => {
      const line = raw.trim();
      if (line === '') return;
      let value: unknown;
      try {
        value = JSON.parse(line);
      } catch {
        this.issues.push({ file: 'events.jsonl', line: index + 1, message: 'Not valid JSON.' });
        return;
      }
      const errors = validateSchema('event', value);
      if (errors.length > 0) {
        const first = errors[0]!;
        this.issues.push({
          file: 'events.jsonl',
          line: index + 1,
          message: `${first.path}: ${first.message}`,
        });
        return;
      }
      events.push(value as MaptaEvent);
    });
    return events;
  }

  paths(prefix: string, suffix: string): string[] {
    return Object.keys(this.files).filter(
      (p) => p.startsWith(prefix) && p.endsWith(suffix) && !p.slice(prefix.length).includes('/'),
    );
  }
}

function readManifest(reader: Reader): { manifest: Manifest; readOnly: boolean } {
  const text = reader.text('manifest.json');
  if (text === undefined) throw new MaptaFormatError('manifest.json is missing.');
  let manifest: unknown;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new MaptaFormatError('manifest.json is not valid JSON.');
  }
  const errors = validateSchema('manifest', manifest);
  if (errors.length > 0) {
    throw new MaptaFormatError(`manifest.json: ${errors[0]!.path} ${errors[0]!.message}`);
  }
  const major = Number((manifest as Manifest).version.split('.')[0]);
  return { manifest: manifest as Manifest, readOnly: major > MAJOR };
}

/** Read the folder form (SPEC 3.1). */
export function readFolder(files: FolderFiles): ReadResult {
  const reader = new Reader(files);
  const { manifest, readOnly } = readManifest(reader);

  const nodes = reader.items<Node>('nodes.json', 'node', true);
  const marks = reader.items<Mark>('marks.json', 'mark', true);
  const attachments = reader.items<Attachment>('attachments.json', 'attachment', false);
  const events = reader.events();

  const texts: Record<string, string> = {};
  const docs: Doc[] = [];
  for (const path of reader.paths('docs/', '.md')) {
    const { meta, body } = parseFrontMatter(reader.text(path) as string);
    if (typeof meta.id !== 'string' || typeof meta.node !== 'string') {
      reader.issues.push({ file: path, message: 'Front matter needs id and node.' });
      continue;
    }
    const hash = textHash(body);
    texts[hash] = body;
    docs.push({ ...meta, kind: (meta.kind as Doc['kind']) ?? 'reference', hash } as Doc);
  }
  const days: DayNote[] = [];
  for (const path of reader.paths('days/', '.md')) {
    const date = path.slice('days/'.length, -'.md'.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      reader.issues.push({ file: path, message: 'Day notes are named YYYY-MM-DD.md.' });
      continue;
    }
    const body = reader.text(path) as string;
    const hash = textHash(body);
    texts[hash] = body;
    days.push({ date, hash });
  }

  const blobs: Record<string, Uint8Array> = {};
  for (const attachment of attachments) {
    const bytes = files[attachment.file];
    if (bytes) blobs[attachment.id] = bytes;
    else reader.issues.push({ file: attachment.file, message: 'Attachment file is missing.' });
  }

  // Objects that appear in the log are rebuilt from it; the rest are kept as written (SPEC 10.4).
  const inLog = new Set(events.map((e) => e.target));
  const seed = snapshotFrom({
    nodes: nodes.filter((n) => !inLog.has(n.id)),
    marks: marks.filter((m) => !inLog.has(m.id)),
    docs: docs.filter((d) => !inLog.has(d.id)),
    attachments: attachments.filter((a) => !inLog.has(a.id)),
    days: days.filter((d) => !inLog.has(d.date)),
    texts,
  });
  const snapshot = replay(events, seed);

  // Bodies live in files; when the log names a body the files do not hold, use the file's.
  const fileDocs = new Map(docs.map((d) => [d.id, d] as const));
  for (const doc of Object.values(snapshot.docs)) {
    const file = fileDocs.get(doc.id);
    if (file && snapshot.texts[doc.hash] === undefined)
      snapshot.docs[doc.id] = { ...doc, hash: file.hash };
  }
  const fileDays = new Map(days.map((d) => [d.date, d] as const));
  for (const day of Object.values(snapshot.days)) {
    const file = fileDays.get(day.date);
    if (file && snapshot.texts[day.hash] === undefined) snapshot.days[day.date] = file;
  }

  return { manifest, snapshot, events: sortEvents(events), blobs, issues: reader.issues, readOnly };
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const json = (value: unknown) => strToU8(`${JSON.stringify(value, null, 2)}\n`);
const byId = <T extends { id: Id }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Write the folder form (SPEC 3.1). */
export function writeFolder(content: MaptaContent): FolderFiles {
  const { snapshot } = content;
  const files: FolderFiles = {
    'manifest.json': json(content.manifest),
    'nodes.json': json(Object.values(snapshot.byId).sort(byId)),
    'marks.json': json(Object.values(snapshot.marks).sort(byId)),
    'events.jsonl': strToU8(
      sortEvents(content.events)
        .map((e) => `${JSON.stringify(e)}\n`)
        .join(''),
    ),
  };
  const attachments = Object.values(snapshot.attachments).sort(byId);
  if (attachments.length > 0) files['attachments.json'] = json(attachments);
  for (const attachment of attachments) {
    const bytes = content.blobs[attachment.id];
    if (bytes) files[attachment.file] = bytes;
  }
  for (const doc of Object.values(snapshot.docs)) {
    const { hash, id, node, kind, title, created_at, ...rest } = doc;
    // Field order of SPEC 8.1, then anything else the document carries.
    const meta = { id, node, kind, title, created_at, ...rest };
    files[`docs/${doc.id}.md`] = strToU8(writeFrontMatter(meta, snapshot.texts[hash] ?? ''));
  }
  for (const day of Object.values(snapshot.days)) {
    files[`days/${day.date}.md`] = strToU8(snapshot.texts[day.hash] ?? '');
  }
  return files;
}

/** Write a `.mapta` ZIP: DEFLATE for JSON/Markdown, STORE for attachments. */
export function writeMapta(content: MaptaContent): Uint8Array {
  const zippable: Zippable = {};
  for (const [path, bytes] of Object.entries(writeFolder(content))) {
    zippable[path] = path.startsWith('attachments/')
      ? [bytes, { level: 0 }]
      : [bytes, { level: 6 }];
  }
  // A fixed time keeps archives of the same content byte-identical.
  return zipSync(zippable, { mtime: new Date('2026-01-01T00:00:00Z') });
}
