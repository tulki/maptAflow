/** Merging two copies (SPEC 11). */
import type { Id, MaptaEvent } from './model';

export interface MergeResult {
  /** Union of both logs, deduplicated by event `id`, in `(hlc, device, id)` order. */
  events: MaptaEvent[];
  /** Events of `b` that `a` did not have. */
  added: number;
  /** Fields of the same object changed by both sides, where the later event won. */
  conflicts: number;
  /** Removed objects that received new content from the other copy: offer to restore (SPEC 11, rule 7). */
  removedWithNewContent: Id[];
}

/** Union of `a` (local) and `b` (incoming). Merging the same copies twice gives the same result. */
export function merge(a: readonly MaptaEvent[], b: readonly MaptaEvent[]): MergeResult {
  throw new Error('not implemented');
}
