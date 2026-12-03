/**
 * "Сохранить копию" and "Загрузить копию" (TZ §4.5, §7.11): a `.mapta` file
 * written from the current state, and a file merged into it (SPEC 11).
 */
import { observe } from '../core/hlc';
import { merge } from '../core/merge';
import { FORMAT_VERSION, type Manifest, type MaptaEvent, type Snapshot } from '../core/model';
import { replay, snapshotFrom } from '../core/reduce';
import { validate } from '../core/rules';
import { localDateAt, timestampAt } from '../core/time';
import { readMapta, writeMapta } from '../format/mapta';
import type { StoragePort } from '../storage/port';
import type { MergeSummary, Notices } from './notices';
import type { Store } from './store';
import type { CopyOutcome } from './wipe';
import pkg from '../../package.json';

export const MAPTA_MEDIA_TYPE = 'application/vnd.mapta+zip';

export interface CopiesDeps {
  store: Store;
  storage: StoragePort;
  notices: Notices;
  save: (events: MaptaEvent[], snapshot: Snapshot) => Promise<void>;
  now: () => number;
  offsetMinutes: (now: number) => number;
}

/** Objects of `snapshot` that no event of `events` targets (SPEC 10.4). */
function outsideLog(snapshot: Snapshot, targets: Set<string>) {
  const keep = <T>(record: Record<string, T>) =>
    Object.entries(record)
      .filter(([key]) => !targets.has(key))
      .map(([, value]) => value);
  return {
    nodes: keep(snapshot.byId),
    marks: keep(snapshot.marks),
    docs: keep(snapshot.docs),
    attachments: keep(snapshot.attachments),
    days: keep(snapshot.days),
  };
}

export function createCopies(deps: CopiesDeps) {
  const { store, storage, notices } = deps;

  function newManifest(): Manifest {
    const now = deps.now();
    return {
      format: 'mapta',
      version: FORMAT_VERSION,
      created_at: timestampAt(now, deps.offsetMinutes(now)),
    };
  }

  /** The whole workspace as a `.mapta` file. */
  async function saveCopy(): Promise<Blob> {
    const manifest: Manifest = {
      ...(await storage.manifest(newManifest)),
      version: FORMAT_VERSION,
      generator: { name: 'maptAflow', version: pkg.version },
    };
    const snapshot = store.snapshot();
    const blobs: Record<string, Uint8Array> = {};
    for (const attachment of Object.values(snapshot.attachments)) {
      const blob = await storage.getBlob(attachment.id);
      if (blob) blobs[attachment.id] = new Uint8Array(await blob.arrayBuffer());
    }
    const bytes = writeMapta({ manifest, snapshot, events: store.events(), blobs });
    return new Blob([bytes as BlobPart], { type: MAPTA_MEDIA_TYPE });
  }

  /** `mapta-2026-11-30.mapta`. */
  function copyFileName(): string {
    const now = deps.now();
    return `mapta-${localDateAt(now, deps.offsetMinutes(now))}.mapta`;
  }

  /**
   * Merge a `.mapta` file into the workspace. Throws `MaptaFormatError` when the
   * file is not a mapta container. Pushes a `merged` notice with the summary.
   */
  async function loadCopy(data: Uint8Array): Promise<MergeSummary> {
    const file = readMapta(data);
    const local = store.snapshot();
    const result = merge(store.events(), file.events);
    const targets = new Set(result.events.map((e) => e.target));

    // Objects outside the log come from both snapshots; the local one wins on a clash.
    const fromFile = outsideLog(file.snapshot, targets);
    const fromLocal = outsideLog(local, targets);
    const byKey = <T>(items: T[], key: (item: T) => string) => [
      ...new Map(items.map((i) => [key(i), i])).values(),
    ];
    const seed = snapshotFrom({
      nodes: byKey([...fromFile.nodes, ...fromLocal.nodes], (n) => n.id),
      marks: byKey([...fromFile.marks, ...fromLocal.marks], (m) => m.id),
      docs: byKey([...fromFile.docs, ...fromLocal.docs], (d) => d.id),
      attachments: byKey([...fromFile.attachments, ...fromLocal.attachments], (a) => a.id),
      days: byKey([...fromFile.days, ...fromLocal.days], (d) => d.date),
      texts: { ...file.snapshot.texts, ...local.texts },
    });
    const snapshot = replay(result.events, seed);

    for (const [id, bytes] of Object.entries(file.blobs)) {
      if (await storage.getBlob(id)) continue;
      const type = snapshot.attachments[id]?.media_type ?? 'application/octet-stream';
      await storage.putBlob(id, new Blob([bytes as BlobPart], { type }));
    }

    let clock = store.clock();
    for (const event of result.events) clock = observe(clock, event.hlc);
    const known = new Set(store.events().map((e) => e.id));
    const added = result.events.filter((e) => !known.has(e.id));
    store.set({ snapshot, events: result.events, clock });
    await deps.save(added, snapshot);

    const summary: MergeSummary = {
      added: result.added,
      conflicts: result.conflicts,
      cycles: snapshot.issues.filter((i) => i.code === 'cycle').length,
      violations: validate(snapshot).length,
      removedWithNewContent: result.removedWithNewContent,
      fileIssues: file.issues.length,
    };
    notices.push({ kind: 'merged', summary });
    return summary;
  }

  return { saveCopy, loadCopy, copyFileName };
}

export type Copies = ReturnType<typeof createCopies>;

/** Offer the file to the person: the share sheet where it can take files, else a download. */
export async function shareOrDownload(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return;
    } catch {
      // Cancelled or refused: fall back to a download.
    }
  }
  download(blob, fileName);
}

/** Start a plain download of the file. */
function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** `showSaveFilePicker` of the File System Access API (not in every browser, nor in lib.dom). */
type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}>;

/** The person closed the dialog (a `DOMException` named `AbortError`). */
const isAbort = (error: unknown) => (error as { name?: unknown } | null)?.name === 'AbortError';

/**
 * Offer the copy before «Стереть всё» and say what became of it: a file the
 * person picked where the browser has a save dialog, else the share sheet,
 * else a plain download. A cancelled dialog or share sheet is `cancelled`,
 * never a silent fall back to a download; other refusals (`NotAllowedError`
 * included) try the next way.
 *
 * The save dialog and the share sheet need the click that started this
 * (transient user activation, about 5 s in Chrome), and building the zip of a
 * large workspace can use it up. So the dialog opens first and the copy is
 * built after the file is picked. Sharing needs the finished file, so there
 * the copy comes first. A failure while building the copy rejects.
 */
export async function deliverCopy(
  makeCopy: () => Promise<Blob>,
  fileName: string,
): Promise<CopyOutcome> {
  let made: Promise<Blob> | undefined;
  const copy = () => (made ??= makeCopy());

  const picker = (globalThis as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (picker) {
    let handle: Awaited<ReturnType<SaveFilePicker>> | undefined;
    try {
      handle = await picker({
        suggestedName: fileName,
        types: [{ description: 'maptA', accept: { [MAPTA_MEDIA_TYPE]: ['.mapta'] } }],
      });
    } catch (error) {
      if (isAbort(error)) return 'cancelled';
    }
    if (handle) {
      const blob = await copy();
      try {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return 'saved';
      } catch {
        // Not written: try the next way.
      }
    }
  }

  const blob = await copy();
  const file = new File([blob], fileName, { type: blob.type });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (error) {
      if (isAbort(error)) return 'cancelled';
    }
  }
  download(blob, fileName);
  return 'downloaded';
}
