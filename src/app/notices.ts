/**
 * Notices (TZ §4.6): a queue of quiet messages, no push notifications.
 * The app records what happened; the UI turns each kind into words from
 * `ui/strings.ts` and decides how long to show it.
 */
import { createSignal } from 'solid-js';
import type { Id } from '../core/model';

export type NoticeBody =
  /** "Снова открыты: …" (C6). */
  | { kind: 'reopened'; nodes: Id[] }
  /** "Вместе закрыто: N · Посмотреть" with "Поднять выше" (C2). */
  | { kind: 'closedAlong'; node: Id; open: Id[]; canMoveUp: boolean }
  /** "Внутри N открытых ведущих — они не засчитаются" (C3). */
  | { kind: 'leadingNotCounted'; node: Id; leading: Id[] }
  /** Saving to the browser failed; the data stays in memory until "Повторить". */
  | { kind: 'saveFailed'; message: string }
  /** "Скрыто · Вернуть" after hiding a node (TZ §7.4). */
  | { kind: 'removed'; node: Id }
  /** Summary after "Загрузить копию" (TZ §7.11). */
  | { kind: 'merged'; summary: MergeSummary };

export type Notice = NoticeBody & { id: number };

export interface MergeSummary {
  /** Events the copy added. */
  added: number;
  /** Fields changed on both sides. */
  conflicts: number;
  /** Moves skipped because they would make a cycle (SPEC 11, rule 5). */
  cycles: number;
  /** Invariant violations after the merge (reported, not repaired). */
  violations: number;
  /** Hidden objects that got new content from the copy: offer to restore. */
  removedWithNewContent: Id[];
  /** Problems found while reading the file. */
  fileIssues: number;
}

export interface Notices {
  list: () => Notice[];
  push: (notice: NoticeBody) => number;
  dismiss: (id: number) => void;
  /** Remove every notice of this kind (e.g. `saveFailed` after a successful retry). */
  dismissKind: (kind: NoticeBody['kind']) => void;
}

export function createNotices(): Notices {
  const [list, setList] = createSignal<Notice[]>([]);
  let next = 1;
  return {
    list,
    push(notice) {
      const id = next++;
      setList((current) => [...current, { ...notice, id }]);
      return id;
    },
    dismiss(id) {
      setList((current) => current.filter((n) => n.id !== id));
    },
    dismissKind(kind) {
      setList((current) => current.filter((n) => n.kind !== kind));
    },
  };
}
