/**
 * Reading and writing `.mapta` (SPEC 3): the ZIP archive and the folder form.
 * Pure: bytes in, bytes out. Browser types (Blob, File) are the app's concern.
 */
import type { Manifest, MaptaEvent, Snapshot } from '../core/model';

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

/** Read a `.mapta` ZIP (STORE and DEFLATE entries). */
export function readMapta(data: Uint8Array): ReadResult {
  throw new Error('not implemented');
}

/** Write a `.mapta` ZIP: DEFLATE for JSON/Markdown, STORE for attachments. */
export function writeMapta(content: MaptaContent): Uint8Array {
  throw new Error('not implemented');
}

/** Read the folder form (SPEC 3.1). */
export function readFolder(files: FolderFiles): ReadResult {
  throw new Error('not implemented');
}

/** Write the folder form (SPEC 3.1). */
export function writeFolder(content: MaptaContent): FolderFiles {
  throw new Error('not implemented');
}
