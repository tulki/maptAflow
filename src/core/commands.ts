/**
 * Commands → events (TZ §6). The only place where events are born.
 * Each command checks `rules` first and returns either the events to append
 * (including immediate consequences, SPEC 10.4) or the rule error.
 */
import type {
  ClockState,
  ClosedStatus,
  DocKind,
  Id,
  LocalDate,
  MaptaEvent,
  NodeType,
  OrderKey,
  RepeatRule,
  RuleError,
  Snapshot,
} from './model';

export interface CommandContext {
  snapshot: Snapshot;
  clock: ClockState;
  /** Device wall clock, ms since epoch. */
  now: number;
  /** Minutes east of UTC, `-Date#getTimezoneOffset()`. Defines `at` and "today". */
  offsetMinutes: number;
  /** ID generator; defaults to `ids.newId`. Injected in tests. */
  newId?: () => Id;
}

/** Something the command did besides the asked change; the app turns these into notices. */
export type Consequence =
  /** A closed node was reopened because a child was added or moved into it (C6). */
  | { kind: 'reopened'; node: Id }
  /** After closing: open descendants now closed with it (C2). `canMoveUp` is false for direct children of a goal. */
  | { kind: 'closedAlong'; node: Id; open: Id[]; canMoveUp: boolean }
  /** Closed with open `leading` inside; they will not count (C3). */
  | { kind: 'leadingNotCounted'; node: Id; leading: Id[] };

export type CommandResult =
  | {
      ok: true;
      events: MaptaEvent[];
      /** Clock after the new events. */
      clock: ClockState;
      consequences: Consequence[];
      /** New text bodies (documents, day notes) keyed by hash, for `Snapshot.texts`. */
      texts?: Record<string, string>;
    }
  | { ok: false; error: RuleError };

// --- Nodes ----------------------------------------------------------------

export function createGoal(
  ctx: CommandContext,
  input: { title: string; target: number; criterion: string; why?: string },
): CommandResult {
  throw new Error('not implemented');
}

/** New child, last among siblings unless `order` is given. Reopens a closed parent (C6). */
export function createNode(
  ctx: CommandContext,
  input: { parent: Id; title: string; type: Exclude<NodeType, 'goal' | 'link'>; order?: OrderKey },
): CommandResult {
  throw new Error('not implemented');
}

export function rename(ctx: CommandContext, id: Id, title: string): CommandResult {
  throw new Error('not implemented');
}

/** Empty string clears the notes. */
export function editNotes(ctx: CommandContext, id: Id, notes: string): CommandResult {
  throw new Error('not implemented');
}

export function editGoal(
  ctx: CommandContext,
  id: Id,
  changes: { title?: string; target?: number; criterion?: string; why?: string },
): CommandResult {
  throw new Error('not implemented');
}

/** `node.type` with type-specific fields added/cleared. Confirmation (K3) is the UI's job. */
export function setType(
  ctx: CommandContext,
  id: Id,
  type: Exclude<NodeType, 'goal' | 'link'>,
): CommandResult {
  throw new Error('not implemented');
}

export function setWeight(ctx: CommandContext, id: Id, weight: number): CommandResult {
  throw new Error('not implemented');
}

/** `null` clears the schedule. */
export function setRepeat(ctx: CommandContext, id: Id, rule: RepeatRule | null): CommandResult {
  throw new Error('not implemented');
}

/** `null` clears the due date. */
export function setDue(ctx: CommandContext, id: Id, due: LocalDate | null): CommandResult {
  throw new Error('not implemented');
}

/** Last among new siblings unless `order` is given. Reopens a closed new parent (C6). */
export function move(ctx: CommandContext, id: Id, newParent: Id, order?: OrderKey): CommandResult {
  throw new Error('not implemented');
}

/** `node.status`; for `done` on `task`/`leading` also an entry in today's mark (T4). */
export function close(
  ctx: CommandContext,
  id: Id,
  status: ClosedStatus,
  reason?: string,
): CommandResult {
  throw new Error('not implemented');
}

export function reopen(ctx: CommandContext, id: Id): CommandResult {
  throw new Error('not implemented');
}

/** "Continue" on a goal: reopen + new `target` (C9). */
export function continueGoal(ctx: CommandContext, id: Id, target: number): CommandResult {
  throw new Error('not implemented');
}

export function remove(ctx: CommandContext, id: Id): CommandResult {
  throw new Error('not implemented');
}

export function restore(ctx: CommandContext, id: Id): CommandResult {
  throw new Error('not implemented');
}

// --- Marks ----------------------------------------------------------------

/** Planned mark for today (T2). */
export function planToday(ctx: CommandContext, nodeId: Id): CommandResult {
  throw new Error('not implemented');
}

/**
 * New entry in the mark of `date` (default: today), creating the mark if absent.
 * `toward` defaults to the previous mark's (T9). `fromTodo` on a `task` also
 * closes it as done (T3).
 */
export function markDone(
  ctx: CommandContext,
  nodeId: Id,
  options?: {
    date?: LocalDate;
    title?: string;
    note?: string;
    toward?: Id | null;
    fromTodo?: boolean;
  },
): CommandResult {
  throw new Error('not implemented');
}

export function editEntry(
  ctx: CommandContext,
  markId: Id,
  entryId: Id,
  changes: { title?: string; note?: string },
): CommandResult {
  throw new Error('not implemented');
}

/** `null` clears `toward`. */
export function setToward(ctx: CommandContext, markId: Id, toward: Id | null): CommandResult {
  throw new Error('not implemented');
}

export function removeMark(ctx: CommandContext, markId: Id): CommandResult {
  throw new Error('not implemented');
}

export function restoreMark(ctx: CommandContext, markId: Id): CommandResult {
  throw new Error('not implemented');
}

export function removeEntry(ctx: CommandContext, markId: Id, entryId: Id): CommandResult {
  throw new Error('not implemented');
}

export function restoreEntry(ctx: CommandContext, markId: Id, entryId: Id): CommandResult {
  throw new Error('not implemented');
}

// --- Content --------------------------------------------------------------

/**
 * `attachment.added` for an already compressed photo. Compression and the
 * blob itself are handled by the app; the attachment ID is the blob key.
 */
export function attachPhoto(
  ctx: CommandContext,
  markId: Id,
  entryId: Id,
  file: { media_type: string; size: number; sha256: string; extension: string },
): CommandResult {
  throw new Error('not implemented');
}

export function removeAttachment(ctx: CommandContext, attachmentId: Id): CommandResult {
  throw new Error('not implemented');
}

/** Markdown document attached to a node (TZ §7.5). */
export function createDoc(
  ctx: CommandContext,
  nodeId: Id,
  input: { kind: DocKind; title?: string; body: string },
): CommandResult {
  throw new Error('not implemented');
}

export function editDoc(
  ctx: CommandContext,
  docId: Id,
  changes: { title?: string; body?: string },
): CommandResult {
  throw new Error('not implemented');
}

export function editDayNote(ctx: CommandContext, date: LocalDate, text: string): CommandResult {
  throw new Error('not implemented');
}
