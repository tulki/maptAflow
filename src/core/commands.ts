/**
 * Commands → events (TZ §6). The only place where events are born.
 * Each command checks `rules` first and returns either the events to append
 * (including immediate consequences, SPEC 10.4) or the rule error.
 */
import { tick } from './hlc';
import { markId as deriveMarkId, newId as defaultNewId, orderBetween, textHash } from './ids';
import {
  DEFAULT_WEIGHT,
  type Attachment,
  type ClockState,
  type ClosedStatus,
  type Doc,
  type DocKind,
  type EditableEntryField,
  type EditableNodeField,
  type Entry,
  type EventOf,
  type EventType,
  type GoalNode,
  type Id,
  type KnownEvent,
  type LocalDate,
  type Mark,
  type MarkHead,
  type MaptaEvent,
  type Node,
  type NodeFields,
  type NodeType,
  type OrderKey,
  type RepeatRule,
  type RuleError,
  type RuleResult,
  type Snapshot,
  type TypeSpecificField,
} from './model';
import { applyAll } from './reduce';
import * as rules from './rules';
import { closePreview } from './state';
import { isLocalDate, localDateAt, timestampAt } from './time';
import { ancestors, children } from './tree';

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
  /**
   * Closed nodes reopened because a child was added or moved into them (C6):
   * every closed ancestor up to the first open one, nearest first. One notice
   * ("Снова открыты: …") for all of them.
   */
  | { kind: 'reopened'; nodes: Id[] }
  /**
   * After closing: open descendants now closed with it (C2). "Поднять выше" moves them
   * to the parent of the closed node, so `canMoveUp` is false only for a goal (no parent).
   */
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

// ---------------------------------------------------------------------------
// Building events
// ---------------------------------------------------------------------------

/** Collects the events of one command. Later events see the earlier ones in `snapshot`. */
class Batch {
  readonly at: string;
  readonly today: LocalDate;
  readonly events: MaptaEvent[] = [];
  readonly consequences: Consequence[] = [];
  readonly texts: Record<string, string> = {};
  clock: ClockState;
  snapshot: Snapshot;
  private readonly makeId: () => Id;

  constructor(private readonly ctx: CommandContext) {
    this.at = timestampAt(ctx.now, ctx.offsetMinutes);
    this.today = localDateAt(ctx.now, ctx.offsetMinutes);
    this.clock = ctx.clock;
    this.snapshot = ctx.snapshot;
    this.makeId = ctx.newId ?? defaultNewId;
  }

  id(): Id {
    return this.makeId();
  }

  emit<T extends EventType>(type: T, target: string, data: EventOf<T>['data']): void {
    const { state, hlc } = tick(this.clock, this.ctx.now);
    this.clock = state;
    const event = {
      id: this.id(),
      at: this.at,
      hlc,
      device: this.clock.device,
      type,
      target,
      data,
    } as KnownEvent;
    this.events.push(event);
    this.snapshot = applyAll(this.snapshot, [event]);
  }

  result(): CommandResult {
    const texts = Object.keys(this.texts).length > 0 ? { texts: this.texts } : {};
    return {
      ok: true,
      events: this.events,
      clock: this.clock,
      consequences: this.consequences,
      ...texts,
    };
  }
}

function refuse(result: RuleResult): CommandResult | null {
  return result.ok ? null : { ok: false, error: result.error };
}

const notFound = (message: string): CommandResult => ({
  ok: false,
  error: { code: 'notFound', message },
});

/** Order key after the last child of `parent` (`null` = roots), ignoring `except`. */
function orderAtEnd(snapshot: Snapshot, parent: Id | null, except?: Id): OrderKey {
  const siblings = children(snapshot, parent).filter((n) => n.id !== except);
  const last = siblings[siblings.length - 1];
  return orderBetween(last ? last.order : null, null);
}

/** Text without surrounding spaces; `null` when empty (clears the field). */
function cleanText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** `{ field: [old, new] }` for fields whose value changes; `null` = absent. */
function diff<T extends object>(
  current: T,
  next: Partial<Record<keyof T & string, unknown>>,
): Record<string, [unknown, unknown]> {
  const changes: Record<string, [unknown, unknown]> = {};
  for (const [field, value] of Object.entries(next)) {
    if (value === undefined) continue;
    const old = (current as Record<string, unknown>)[field] ?? null;
    if (old !== value) changes[field] = [old, value];
  }
  return changes;
}

function emitNodeUpdate(
  batch: Batch,
  node: Node,
  next: Partial<Record<EditableNodeField, unknown>>,
): void {
  const changes = diff(node as NodeFields, next);
  if (Object.keys(changes).length > 0) {
    batch.emit('node.updated', node.id, changes as EventOf<'node.updated'>['data']);
  }
}

/**
 * Reopen the closed parent and every closed ancestor above it, up to the
 * first open one (the goal included), when a node is added or moved in (C6).
 * One `node.status` event per node.
 */
function reopenUpwards(batch: Batch, parentId: Id): void {
  const reopened: Id[] = [];
  for (const node of [batch.snapshot.byId[parentId], ...ancestors(batch.snapshot, parentId)]) {
    if (!node || node.type === 'link' || node.status === 'active') break;
    batch.emit('node.status', node.id, { from: node.status, to: 'active' });
    reopened.push(node.id);
  }
  if (reopened.length > 0) batch.consequences.push({ kind: 'reopened', nodes: reopened });
}

/** `toward` of the latest earlier mark of the node (T9). */
function previousToward(snapshot: Snapshot, nodeId: Id, date: LocalDate): Id | undefined {
  let best: Mark | undefined;
  for (const id of snapshot.marksByNode[nodeId] ?? []) {
    const mark = snapshot.marks[id];
    if (!mark || mark.removed || mark.date >= date) continue;
    if (!best || mark.date > best.date) best = mark;
  }
  return best?.toward;
}

/** New entry in the mark of (node, date); creates or restores the mark. */
function addEntry(
  batch: Batch,
  nodeId: Id,
  date: LocalDate,
  options: { title?: string; note?: string; toward?: Id | null; failed?: boolean },
): void {
  const id = deriveMarkId(nodeId, date);
  const existing = batch.snapshot.marks[id];
  if (existing?.removed) batch.emit('mark.restored', id, {});

  const entry: Entry = { id: batch.id(), at: batch.at };
  const title = options.title === undefined ? null : cleanText(options.title);
  const note = options.note === undefined ? null : cleanText(options.note);
  if (title !== null) entry.title = title;
  if (note !== null) entry.note = note;
  if (options.failed) entry.failed = true;

  if (!existing) {
    const head: MarkHead = { id, node: nodeId, date };
    const toward =
      options.toward === undefined ? previousToward(batch.snapshot, nodeId, date) : options.toward;
    if (toward) head.toward = toward;
    batch.emit('mark.entry.added', id, { mark: head, entry });
    return;
  }
  if (options.toward !== undefined && (existing.toward ?? null) !== options.toward) {
    batch.emit('mark.updated', id, { toward: [existing.toward ?? null, options.toward] });
  }
  batch.emit('mark.entry.added', id, { mark: markHead(existing), entry });
}

function markHead(mark: Mark): MarkHead {
  const { entries: _entries, ...head } = mark;
  return head;
}

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

export function createGoal(
  ctx: CommandContext,
  input: { title: string; target: number; criterion: string; why?: string },
): CommandResult {
  const refused = refuse(rules.canCreateGoal(input));
  if (refused) return refused;
  const batch = new Batch(ctx);
  const goal: GoalNode = {
    id: batch.id(),
    parent: null,
    type: 'goal',
    title: input.title.trim(),
    status: 'active',
    order: orderAtEnd(ctx.snapshot, null),
    target: input.target,
    criterion: input.criterion.trim(),
    created_at: batch.at,
    updated_at: batch.at,
  };
  const why = input.why === undefined ? null : cleanText(input.why);
  if (why !== null) goal.why = why;
  batch.emit('node.created', goal.id, goal);
  return batch.result();
}

/** New child, last among siblings unless `order` is given. Reopens closed ancestors (C6). */
export function createNode(
  ctx: CommandContext,
  input: { parent: Id; title: string; type: Exclude<NodeType, 'goal' | 'link'>; order?: OrderKey },
): CommandResult {
  const refused = refuse(rules.canCreateNode(ctx.snapshot, input.parent, input.type, input.title));
  if (refused) return refused;
  const batch = new Batch(ctx);
  const node = {
    id: batch.id(),
    parent: input.parent,
    type: input.type,
    title: input.title.trim(),
    status: 'active',
    order: input.order ?? orderAtEnd(ctx.snapshot, input.parent),
    created_at: batch.at,
    updated_at: batch.at,
    ...(input.type === 'leading' ? { weight: DEFAULT_WEIGHT } : {}),
  } as Node;
  batch.emit('node.created', node.id, node);
  reopenUpwards(batch, input.parent);
  return batch.result();
}

export function rename(ctx: CommandContext, id: Id, title: string): CommandResult {
  const refused = refuse(rules.canRename(ctx.snapshot, id, title));
  if (refused) return refused;
  const batch = new Batch(ctx);
  emitNodeUpdate(batch, ctx.snapshot.byId[id] as Node, { title: title.trim() });
  return batch.result();
}

/** Empty string clears the notes. */
export function editNotes(ctx: CommandContext, id: Id, notes: string): CommandResult {
  const node = ctx.snapshot.byId[id];
  if (!node) return notFound('Пункт не найден.');
  const batch = new Batch(ctx);
  const value = notes.trim() === '' ? null : notes;
  const changes = diff(node as NodeFields, { notes: value });
  if (Object.keys(changes).length > 0) {
    batch.emit('node.updated', id, changes as EventOf<'node.updated'>['data']);
  }
  return batch.result();
}

export function editGoal(
  ctx: CommandContext,
  id: Id,
  changes: { title?: string; target?: number; criterion?: string; why?: string },
): CommandResult {
  const refused = refuse(rules.canEditGoal(ctx.snapshot, id, changes));
  if (refused) return refused;
  const goal = ctx.snapshot.byId[id] as GoalNode;
  const batch = new Batch(ctx);
  const next: Partial<Record<EditableNodeField, unknown>> = {
    title: changes.title?.trim(),
    target: changes.target,
    criterion: changes.criterion?.trim(),
  };
  const updates = diff(goal as NodeFields, next);
  if (changes.why !== undefined) {
    const why = cleanText(changes.why);
    if ((goal.why ?? null) !== why) updates.why = [goal.why ?? null, why];
  }
  if (Object.keys(updates).length > 0) {
    batch.emit('node.updated', id, updates as EventOf<'node.updated'>['data']);
  }
  return batch.result();
}

/** Type-specific fields each type may keep. */
const OWN_FIELDS: Partial<Record<NodeType, TypeSpecificField[]>> = {
  leading: ['weight'],
  repeat: ['repeat'],
  task: ['due'],
};

/** `node.type` with type-specific fields added/cleared. Confirmation (K3) is the UI's job. */
export function setType(
  ctx: CommandContext,
  id: Id,
  type: Exclude<NodeType, 'goal' | 'link'>,
): CommandResult {
  const refused = refuse(rules.canSetType(ctx.snapshot, id, type));
  if (refused) return refused;
  const node = ctx.snapshot.byId[id] as NodeFields;
  const batch = new Batch(ctx);
  if (node.type === type) return batch.result();
  const data: Record<string, unknown> = { from: node.type, to: type };
  const keep = OWN_FIELDS[type] ?? [];
  for (const field of ['weight', 'repeat', 'due'] as const) {
    if (node[field] !== undefined && !keep.includes(field)) data[field] = null;
  }
  if (type === 'leading' && node.weight === undefined) data.weight = DEFAULT_WEIGHT;
  batch.emit('node.type', id, data as EventOf<'node.type'>['data']);
  return batch.result();
}

export function setWeight(ctx: CommandContext, id: Id, weight: number): CommandResult {
  const refused = refuse(rules.canSetWeight(ctx.snapshot, id, weight));
  if (refused) return refused;
  const batch = new Batch(ctx);
  emitNodeUpdate(batch, ctx.snapshot.byId[id] as Node, { weight });
  return batch.result();
}

/** `null` clears the schedule. */
export function setRepeat(ctx: CommandContext, id: Id, rule: RepeatRule | null): CommandResult {
  const refused = refuse(rules.canSetRepeat(ctx.snapshot, id, rule));
  if (refused) return refused;
  const batch = new Batch(ctx);
  emitNodeUpdate(batch, ctx.snapshot.byId[id] as Node, { repeat: rule });
  return batch.result();
}

/** `null` clears the due date. */
export function setDue(ctx: CommandContext, id: Id, due: LocalDate | null): CommandResult {
  const refused = refuse(rules.canSetDue(ctx.snapshot, id, due));
  if (refused) return refused;
  const batch = new Batch(ctx);
  emitNodeUpdate(batch, ctx.snapshot.byId[id] as Node, { due });
  return batch.result();
}

/** Last among new siblings unless `order` is given. Reopens closed ancestors (C6). */
export function move(ctx: CommandContext, id: Id, newParent: Id, order?: OrderKey): CommandResult {
  const refused = refuse(rules.canMove(ctx.snapshot, id, newParent));
  if (refused) return refused;
  const node = ctx.snapshot.byId[id] as Node;
  const batch = new Batch(ctx);
  batch.emit('node.moved', id, {
    from: node.parent,
    to: newParent,
    order: order ?? orderAtEnd(ctx.snapshot, newParent, id),
  });
  reopenUpwards(batch, newParent);
  return batch.result();
}

/** `node.status`; for `done` on `task`/`leading` also an entry in today's mark (T4). */
export function close(
  ctx: CommandContext,
  id: Id,
  status: ClosedStatus,
  reason?: string,
): CommandResult {
  const refused = refuse(rules.canClose(ctx.snapshot, id, status, reason));
  if (refused) return refused;
  const node = ctx.snapshot.byId[id] as Exclude<Node, { type: 'link' }>;
  const batch = new Batch(ctx);
  // Consequences are computed before the status changes, as the person saw the tree.
  const { open, canMoveUp, openLeading } = closePreview(ctx.snapshot, id);

  const data: EventOf<'node.status'>['data'] = { from: node.status, to: status };
  const why = reason === undefined ? null : cleanText(reason);
  if (why !== null) data.reason = why;
  batch.emit('node.status', id, data);
  if (status === 'done' && (node.type === 'task' || node.type === 'leading')) {
    addEntry(batch, id, batch.today, {});
  }

  if (open.length > 0) batch.consequences.push({ kind: 'closedAlong', node: id, open, canMoveUp });
  if (openLeading.length > 0) {
    batch.consequences.push({ kind: 'leadingNotCounted', node: id, leading: openLeading });
  }
  return batch.result();
}

export function reopen(ctx: CommandContext, id: Id): CommandResult {
  const refused = refuse(rules.canReopen(ctx.snapshot, id));
  if (refused) return refused;
  const node = ctx.snapshot.byId[id] as Exclude<Node, { type: 'link' }>;
  const batch = new Batch(ctx);
  batch.emit('node.status', id, { from: node.status, to: 'active' });
  return batch.result();
}

/** "Continue" on a goal: reopen + new `target` (C9). */
export function continueGoal(ctx: CommandContext, id: Id, target: number): CommandResult {
  const refused = refuse(rules.canEditGoal(ctx.snapshot, id, { target }));
  if (refused) return refused;
  const goal = ctx.snapshot.byId[id] as GoalNode;
  const batch = new Batch(ctx);
  if (goal.status !== 'active') batch.emit('node.status', id, { from: goal.status, to: 'active' });
  emitNodeUpdate(batch, goal, { target });
  return batch.result();
}

export function remove(ctx: CommandContext, id: Id): CommandResult {
  const refused = refuse(rules.canRemove(ctx.snapshot, id));
  if (refused) return refused;
  const batch = new Batch(ctx);
  batch.emit('node.removed', id, {});
  return batch.result();
}

export function restore(ctx: CommandContext, id: Id): CommandResult {
  const refused = refuse(rules.canRestore(ctx.snapshot, id));
  if (refused) return refused;
  const batch = new Batch(ctx);
  batch.emit('node.restored', id, {});
  return batch.result();
}

// ---------------------------------------------------------------------------
// Marks
// ---------------------------------------------------------------------------

/** Planned mark for today (T2). */
export function planToday(ctx: CommandContext, nodeId: Id): CommandResult {
  const today = localDateAt(ctx.now, ctx.offsetMinutes);
  const refused = refuse(rules.canPlan(ctx.snapshot, nodeId, today));
  if (refused) return refused;
  const batch = new Batch(ctx);
  const id = deriveMarkId(nodeId, today);
  if (ctx.snapshot.marks[id]) {
    batch.emit('mark.restored', id, {});
    return batch.result();
  }
  const mark: Mark = { id, node: nodeId, date: today, entries: [] };
  const toward = previousToward(ctx.snapshot, nodeId, today);
  if (toward) mark.toward = toward;
  batch.emit('mark.planned', id, mark);
  return batch.result();
}

/**
 * New entry in the mark of `date` (default: today), creating the mark if absent.
 * `toward` defaults to the previous mark's (T9). `fromTodo` on a `task` also
 * closes it as done (T3).
 */
export function markDone(
  ctx: CommandContext,
  nodeId: Id,
  options: {
    date?: LocalDate;
    title?: string;
    note?: string;
    toward?: Id | null;
    fromTodo?: boolean;
  } = {},
): CommandResult {
  const date = options.date ?? localDateAt(ctx.now, ctx.offsetMinutes);
  const refused =
    refuse(rules.canMark(ctx.snapshot, nodeId, date)) ??
    refuse(rules.checkToward(ctx.snapshot, options.toward));
  if (refused) return refused;
  const batch = new Batch(ctx);
  addEntry(batch, nodeId, date, options);
  const node = ctx.snapshot.byId[nodeId] as Node;
  if (options.fromTodo && node.type === 'task' && node.status === 'active') {
    batch.emit('node.status', nodeId, { from: 'active', to: 'done' });
  }
  return batch.result();
}

/**
 * «Не вышло сегодня…» of a result: an approach of that day marked `failed`,
 * with a reason (SPEC 7.2). It never counts (SPEC 9).
 */
export function markMissed(
  ctx: CommandContext,
  nodeId: Id,
  options: { date?: LocalDate; reason: string },
): CommandResult {
  const date = options.date ?? localDateAt(ctx.now, ctx.offsetMinutes);
  const refused = refuse(rules.canMarkMissed(ctx.snapshot, nodeId, date, options.reason));
  if (refused) return refused;
  const batch = new Batch(ctx);
  addEntry(batch, nodeId, date, { note: options.reason, failed: true });
  return batch.result();
}

/**
 * «−1»: hide one entry of a day; when no visible entry is left, the mark goes
 * too (else it would read as planned, SPEC 7.3). Other days are never touched.
 */
export function takeBack(ctx: CommandContext, markId: Id, entryId: Id): CommandResult {
  const found = findEntry(ctx.snapshot, markId, entryId);
  if (!found) return notFound('Запись не найдена.');
  const [mark, entry] = found;
  const batch = new Batch(ctx);
  if (entry.removed) return batch.result();
  batch.emit('mark.entry.removed', markId, { entry: entryId });
  const left = mark.entries.some((e) => !e.removed && e.id !== entryId);
  if (!left && !mark.removed) batch.emit('mark.removed', markId, {});
  return batch.result();
}

function findEntry(snapshot: Snapshot, markId: Id, entryId: Id): [Mark, Entry] | null {
  const mark = snapshot.marks[markId];
  const entry = mark?.entries.find((e) => e.id === entryId);
  return mark && entry ? [mark, entry] : null;
}

export function editEntry(
  ctx: CommandContext,
  markId: Id,
  entryId: Id,
  changes: { title?: string; note?: string },
): CommandResult {
  const found = findEntry(ctx.snapshot, markId, entryId);
  if (!found) return notFound('Запись не найдена.');
  const [, entry] = found;
  const batch = new Batch(ctx);
  const updates: Record<string, [unknown, unknown]> = {};
  for (const field of ['title', 'note'] as const satisfies readonly EditableEntryField[]) {
    const value = changes[field];
    if (value === undefined) continue;
    const next = cleanText(value);
    if ((entry[field] ?? null) !== next) updates[field] = [entry[field] ?? null, next];
  }
  if (Object.keys(updates).length > 0) {
    batch.emit('mark.entry.updated', markId, {
      entry: entryId,
      ...updates,
    } as EventOf<'mark.entry.updated'>['data']);
  }
  return batch.result();
}

/** `null` clears `toward`. */
export function setToward(ctx: CommandContext, markId: Id, toward: Id | null): CommandResult {
  const refused = refuse(rules.canSetToward(ctx.snapshot, markId, toward));
  if (refused) return refused;
  const mark = ctx.snapshot.marks[markId] as Mark;
  const batch = new Batch(ctx);
  if ((mark.toward ?? null) !== toward) {
    batch.emit('mark.updated', markId, { toward: [mark.toward ?? null, toward] });
  }
  return batch.result();
}

function markFlag(
  ctx: CommandContext,
  markId: Id,
  type: 'mark.removed' | 'mark.restored',
): CommandResult {
  const mark = ctx.snapshot.marks[markId];
  if (!mark) return notFound('Отметка не найдена.');
  const batch = new Batch(ctx);
  if (!!mark.removed !== (type === 'mark.removed')) batch.emit(type, markId, {});
  return batch.result();
}

export function removeMark(ctx: CommandContext, markId: Id): CommandResult {
  return markFlag(ctx, markId, 'mark.removed');
}

export function restoreMark(ctx: CommandContext, markId: Id): CommandResult {
  return markFlag(ctx, markId, 'mark.restored');
}

function entryFlag(
  ctx: CommandContext,
  markId: Id,
  entryId: Id,
  type: 'mark.entry.removed' | 'mark.entry.restored',
): CommandResult {
  const found = findEntry(ctx.snapshot, markId, entryId);
  if (!found) return notFound('Запись не найдена.');
  const batch = new Batch(ctx);
  if (!!found[1].removed !== (type === 'mark.entry.removed')) {
    batch.emit(type, markId, { entry: entryId });
  }
  return batch.result();
}

export function removeEntry(ctx: CommandContext, markId: Id, entryId: Id): CommandResult {
  return entryFlag(ctx, markId, entryId, 'mark.entry.removed');
}

export function restoreEntry(ctx: CommandContext, markId: Id, entryId: Id): CommandResult {
  return entryFlag(ctx, markId, entryId, 'mark.entry.restored');
}

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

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
  if (!findEntry(ctx.snapshot, markId, entryId)) return notFound('Запись не найдена.');
  const batch = new Batch(ctx);
  const id = batch.id();
  const attachment: Attachment = {
    id,
    owner: { mark: markId, entry: entryId },
    file: `attachments/${id}.${file.extension.replace(/^\./, '')}`,
    media_type: file.media_type,
    size: file.size,
    sha256: file.sha256,
    created_at: batch.at,
  };
  batch.emit('attachment.added', id, attachment);
  return batch.result();
}

export function removeAttachment(ctx: CommandContext, attachmentId: Id): CommandResult {
  const attachment = ctx.snapshot.attachments[attachmentId];
  if (!attachment) return notFound('Вложение не найдено.');
  const batch = new Batch(ctx);
  if (!attachment.removed) batch.emit('attachment.removed', attachmentId, {});
  return batch.result();
}

/** Markdown document attached to a node (TZ §7.5). */
export function createDoc(
  ctx: CommandContext,
  nodeId: Id,
  input: { kind: DocKind; title?: string; body: string },
): CommandResult {
  if (!ctx.snapshot.byId[nodeId]) return notFound('Пункт не найден.');
  const batch = new Batch(ctx);
  const hash = textHash(input.body);
  const doc: Doc = { id: batch.id(), node: nodeId, kind: input.kind, created_at: batch.at, hash };
  const title = input.title === undefined ? null : cleanText(input.title);
  if (title !== null) doc.title = title;
  batch.texts[hash] = input.body;
  batch.emit('doc.created', doc.id, doc);
  return batch.result();
}

export function editDoc(
  ctx: CommandContext,
  docId: Id,
  changes: { title?: string; body?: string },
): CommandResult {
  const doc = ctx.snapshot.docs[docId];
  if (!doc) return notFound('Документ не найден.');
  const batch = new Batch(ctx);
  let next: Doc = { ...doc };
  if (changes.title !== undefined) {
    const title = cleanText(changes.title);
    const { title: _old, ...rest } = next;
    next = title === null ? rest : { ...rest, title };
  }
  if (changes.body !== undefined) {
    next.hash = textHash(changes.body);
    batch.texts[next.hash] = changes.body;
  }
  if (next.hash !== doc.hash || next.title !== doc.title) batch.emit('doc.updated', docId, next);
  return batch.result();
}

export function editDayNote(ctx: CommandContext, date: LocalDate, text: string): CommandResult {
  if (!isLocalDate(date)) {
    return { ok: false, error: { code: 'badDate', message: 'Неверная дата.' } };
  }
  const batch = new Batch(ctx);
  const hash = textHash(text);
  if (ctx.snapshot.days[date]?.hash === hash) return batch.result();
  batch.texts[hash] = text;
  batch.emit('day.updated', date, { date, hash });
  return batch.result();
}
