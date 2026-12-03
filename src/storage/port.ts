/** Storage port (TZ §4.5). Adapters: IndexedDB (MVP), file binding (later). */
import type { ClockState, Manifest, MaptaEvent, Snapshot } from '../core/model';

export interface LoadedState {
  snapshot: Snapshot;
  events: MaptaEvent[];
  clock: ClockState;
}

export interface StoragePort {
  load(): Promise<LoadedState>;
  /** Append events and store the resulting snapshot, atomically (one transaction). */
  append(events: MaptaEvent[], snapshot: Snapshot): Promise<void>;
  /** Attachment bytes by attachment ID. */
  putBlob(id: string, blob: Blob): Promise<void>;
  getBlob(id: string): Promise<Blob | undefined>;
  /** Manifest of this workspace; `create` makes it on first use. */
  manifest(create: () => Manifest): Promise<Manifest>;
  /**
   * Erase everything this storage holds, in one transaction (TZ §7.9). Not a
   * model command: it makes no events. The next `load` starts empty.
   */
  wipe(): Promise<void>;
}

/**
 * `append`, `putBlob` or `manifest` refused because the storage was wiped after this instance loaded
 * it (another tab erased everything). The caller should reload, not retry.
 */
export class StorageWipedError extends Error {
  constructor() {
    super('The storage was erased after it was loaded.');
    this.name = 'StorageWipedError';
  }
}
