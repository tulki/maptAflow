/**
 * «Сохранить копию и стереть» (TZ §7.9): the storage is wiped only after the
 * copy is known to be kept. Pure flow over injected steps; tested in Node.
 */

/** What happened to the copy offered to the person. */
export type CopyOutcome =
  /** Written to a file the person picked. */
  | 'saved'
  /** Handed to the share sheet, which accepted it. */
  | 'shared'
  /** A plain download was started; the page cannot see it finish. */
  | 'downloaded'
  /** The person closed the picker or the share sheet. */
  | 'cancelled';

export interface SaveThenWipeSteps {
  makeCopy: () => Promise<Blob>;
  deliver: (blob: Blob) => Promise<CopyOutcome>;
  /** After a plain download: ask the person whether the file is there. */
  confirmDownloaded: () => Promise<boolean>;
  wipe: () => Promise<void>;
}

export type SaveThenWipeResult = 'wiped' | 'kept';

/**
 * Make the copy, offer it, and wipe only when it was saved or shared, or the
 * person confirms the download. A failure while making or offering the copy
 * rejects without wiping.
 */
export async function saveCopyThenWipe(steps: SaveThenWipeSteps): Promise<SaveThenWipeResult> {
  const blob = await steps.makeCopy();
  const outcome = await steps.deliver(blob);
  const kept =
    outcome === 'saved' ||
    outcome === 'shared' ||
    (outcome === 'downloaded' && (await steps.confirmDownloaded()));
  if (!kept) return 'kept';
  await steps.wipe();
  return 'wiped';
}
