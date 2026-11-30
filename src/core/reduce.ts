/**
 * Applying events to a snapshot (SPEC 10). Replay never creates events.
 */
import type { Attachment, DayNote, Doc, Mark, MaptaEvent, Node, Snapshot } from './model';

export function emptySnapshot(): Snapshot {
  throw new Error('not implemented');
}

/**
 * Snapshot from plain objects (e.g. the snapshot files of a `.mapta`), with
 * indexes built. Unknown fields on the objects are kept.
 */
export function snapshotFrom(parts: {
  nodes?: readonly Node[];
  marks?: readonly Mark[];
  docs?: readonly Doc[];
  attachments?: readonly Attachment[];
  days?: readonly DayNote[];
  texts?: Readonly<Record<string, string>>;
}): Snapshot {
  throw new Error('not implemented');
}

/**
 * Apply one event; returns a new snapshot, the input is not changed.
 * Unknown event types are skipped. A `node.moved` that would create a cycle
 * is skipped and recorded in `issues` (SPEC 11, rule 5).
 */
export function apply(snapshot: Snapshot, event: MaptaEvent): Snapshot {
  throw new Error('not implemented');
}

/**
 * Rebuild the snapshot from a log, ordered by `(hlc, device, id)`.
 * Objects in `seed` that no event touches are kept as they are (SPEC 10.4).
 */
export function replay(events: readonly MaptaEvent[], seed?: Snapshot): Snapshot {
  throw new Error('not implemented');
}

/** Order of the log: `(hlc, device, id)`. */
export function compareEvents(a: MaptaEvent, b: MaptaEvent): number {
  throw new Error('not implemented');
}

/** Sorted copy of the log. */
export function sortEvents(events: readonly MaptaEvent[]): MaptaEvent[] {
  throw new Error('not implemented');
}
