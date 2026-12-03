/**
 * Applying events to a snapshot (SPEC 10). Replay never creates events.
 *
 * Internally a "draft" is a snapshot whose records (and the `issues` array)
 * are private copies, so they may be changed in place. Values stored in the
 * records (nodes, marks, index arrays) are never changed in place: they are
 * replaced by new values, so snapshots handed out earlier stay valid.
 */
import {
  ROOT_KEY,
  type Attachment,
  type DayNote,
  type Doc,
  type Entry,
  type Id,
  type KnownEvent,
  type Mark,
  type MaptaEvent,
  type Node,
  type NodeFields,
  type Snapshot,
  type TypeChange,
} from './model';

export function emptySnapshot(): Snapshot {
  return {
    byId: {},
    marks: {},
    docs: {},
    attachments: {},
    days: {},
    texts: {},
    childrenByParent: {},
    marksByNode: {},
    marksByToward: {},
    marksByDate: {},
    typeChanges: {},
    issues: [],
  };
}

/** Private copies of every record, so the result can be changed in place. */
function draftOf(snapshot: Snapshot): Snapshot {
  return {
    byId: { ...snapshot.byId },
    marks: { ...snapshot.marks },
    docs: { ...snapshot.docs },
    attachments: { ...snapshot.attachments },
    days: { ...snapshot.days },
    texts: { ...snapshot.texts },
    childrenByParent: { ...snapshot.childrenByParent },
    marksByNode: { ...snapshot.marksByNode },
    marksByToward: { ...snapshot.marksByToward },
    marksByDate: { ...snapshot.marksByDate },
    typeChanges: { ...snapshot.typeChanges },
    issues: [...snapshot.issues],
  };
}

// ---------------------------------------------------------------------------
// Indexes
// ---------------------------------------------------------------------------

/** Sibling order: `order` byte-wise, ties by `id` (SPEC 4.5). */
export function compareSiblings(a: Node, b: Node): number {
  if (a.order !== b.order) return a.order < b.order ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function parentKey(node: Node): string {
  return node.parent ?? ROOT_KEY;
}

function withoutId(list: readonly Id[] | undefined, id: Id): Id[] | undefined {
  if (!list || !list.includes(id)) return list ? [...list] : undefined;
  return list.filter((x) => x !== id);
}

function setList(index: Record<string, Id[]>, key: string, list: Id[] | undefined): void {
  if (!list || list.length === 0) delete index[key];
  else index[key] = list;
}

function insertChild(draft: Snapshot, node: Node): void {
  const key = parentKey(node);
  const list = [...(draft.childrenByParent[key] ?? [])];
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const other = draft.byId[list[mid] as Id];
    if (other && compareSiblings(other, node) < 0) lo = mid + 1;
    else hi = mid;
  }
  list.splice(lo, 0, node.id);
  draft.childrenByParent[key] = list;
}

/** Keep `childrenByParent` right after `byId[id]` changed from `before`. */
function reindexNode(draft: Snapshot, before: Node | undefined, after: Node): void {
  if (before && parentKey(before) === parentKey(after) && before.order === after.order) return;
  if (before) {
    const key = parentKey(before);
    setList(draft.childrenByParent, key, withoutId(draft.childrenByParent[key], before.id));
  }
  insertChild(draft, after);
}

function addTo(index: Record<string, Id[]>, key: string | undefined, id: Id): void {
  if (key === undefined) return;
  const list = index[key] ?? [];
  if (!list.includes(id)) index[key] = [...list, id];
}

function removeFrom(index: Record<string, Id[]>, key: string | undefined, id: Id): void {
  if (key === undefined) return;
  setList(index, key, withoutId(index[key], id));
}

/** Keep the mark indexes right after `marks[id]` changed from `before`. */
function reindexMark(draft: Snapshot, before: Mark | undefined, after: Mark): void {
  if (before?.node !== after.node) {
    removeFrom(draft.marksByNode, before?.node, after.id);
    addTo(draft.marksByNode, after.node, after.id);
  }
  if (before?.toward !== after.toward) {
    removeFrom(draft.marksByToward, before?.toward, after.id);
    addTo(draft.marksByToward, after.toward, after.id);
  }
  if (before?.date !== after.date) {
    removeFrom(draft.marksByDate, before?.date, after.id);
    addTo(draft.marksByDate, after.date, after.id);
  }
}

function rebuildIndexes(draft: Snapshot): void {
  draft.childrenByParent = {};
  draft.marksByNode = {};
  draft.marksByToward = {};
  draft.marksByDate = {};
  const byParent: Record<string, Node[]> = {};
  for (const node of Object.values(draft.byId)) {
    (byParent[parentKey(node)] ??= []).push(node);
  }
  for (const [key, nodes] of Object.entries(byParent)) {
    draft.childrenByParent[key] = nodes.sort(compareSiblings).map((n) => n.id);
  }
  for (const mark of Object.values(draft.marks)) reindexMark(draft, undefined, mark);
}

// ---------------------------------------------------------------------------
// Applying one event to a draft
// ---------------------------------------------------------------------------

/** Set or clear (`null`/`undefined`) a field on a copy. */
function setField<T extends object>(obj: T, field: string, value: unknown): T {
  const copy = { ...obj } as Record<string, unknown>;
  if (value === null || value === undefined) delete copy[field];
  else copy[field] = value;
  return copy as T;
}

/** Apply `{ field: [old, new] }` changes: the new value wins, `null` clears. */
function applyChanges<T extends object>(obj: T, changes: object, skip: readonly string[]): T {
  let result = obj;
  for (const [field, change] of Object.entries(changes)) {
    if (skip.includes(field) || !Array.isArray(change)) continue;
    result = setField(result, field, change[1]);
  }
  return result;
}

/** Would making `to` the parent of `id` create a cycle? */
function wouldCycle(draft: Snapshot, id: Id, to: Id | null): boolean {
  const seen = new Set<Id>();
  let cursor: Id | null = to;
  while (cursor !== null && !seen.has(cursor)) {
    if (cursor === id) return true;
    seen.add(cursor);
    cursor = draft.byId[cursor]?.parent ?? null;
  }
  return false;
}

function putNode(draft: Snapshot, node: Node, index: boolean): void {
  const before = draft.byId[node.id];
  draft.byId[node.id] = node;
  if (index) reindexNode(draft, before, node);
}

function putMark(draft: Snapshot, mark: Mark, index: boolean): void {
  const before = draft.marks[mark.id];
  draft.marks[mark.id] = mark;
  if (index) reindexMark(draft, before, mark);
}

function updateEntry(mark: Mark, entryId: Id, change: (entry: Entry) => Entry): Mark | undefined {
  let found = false;
  const entries = mark.entries.map((entry) => {
    if (entry.id !== entryId) return entry;
    found = true;
    return change(entry);
  });
  return found ? { ...mark, entries } : undefined;
}

function issue(draft: Snapshot, event: MaptaEvent, code: 'cycle' | 'missingTarget'): void {
  draft.issues.push({ event: event.id, code });
}

function applyNodeEvent(draft: Snapshot, event: KnownEvent, index: boolean): void {
  if (event.type === 'node.created') {
    putNode(draft, { ...event.data, id: event.target } as Node, index);
    return;
  }
  const node = draft.byId[event.target];
  if (!node) {
    issue(draft, event, 'missingTarget');
    return;
  }
  let next: Node = node;
  switch (event.type) {
    case 'node.updated':
      next = applyChanges(node, event.data, []);
      break;
    case 'node.moved': {
      if (wouldCycle(draft, node.id, event.data.to)) {
        issue(draft, event, 'cycle');
        return;
      }
      next = { ...node, parent: event.data.to, order: event.data.order } as Node;
      break;
    }
    case 'node.type': {
      const { from, to, ...fields } = event.data;
      const change = { at: event.at, from, to };
      draft.typeChanges[node.id] = [...(draft.typeChanges[node.id] ?? []), change];
      let changed = { ...node, type: to } as NodeFields;
      for (const [field, value] of Object.entries(fields)) {
        changed = setField(changed, field, value);
      }
      next = changed as Node;
      break;
    }
    case 'node.status': {
      const { to, reason } = event.data;
      let changed = { ...node, status: to } as NodeFields;
      changed = setField(changed, 'reason', to === 'active' ? null : reason);
      changed = setField(changed, 'closed_at', to === 'active' ? null : event.at);
      next = changed as Node;
      break;
    }
    case 'node.removed':
      next = { ...node, removed: true };
      break;
    case 'node.restored':
      next = setField(node, 'removed', null);
      break;
  }
  putNode(draft, { ...next, updated_at: event.at }, index);
}

function applyMarkEvent(draft: Snapshot, event: KnownEvent, index: boolean): void {
  const mark = draft.marks[event.target];
  switch (event.type) {
    case 'mark.planned':
      if (!mark) putMark(draft, { ...event.data, id: event.target, entries: [] }, index);
      return;
    case 'mark.entry.added': {
      const base: Mark = mark ?? { ...event.data.mark, id: event.target, entries: [] };
      // Entries are united by entry id (SPEC 11, rule 4).
      if (base.entries.some((e) => e.id === event.data.entry.id)) {
        if (!mark) putMark(draft, base, index);
        return;
      }
      putMark(draft, { ...base, entries: [...base.entries, event.data.entry] }, index);
      return;
    }
  }
  if (!mark) {
    issue(draft, event, 'missingTarget');
    return;
  }
  let next: Mark | undefined = mark;
  switch (event.type) {
    case 'mark.updated':
      next = applyChanges(mark, event.data, []);
      break;
    case 'mark.removed':
      next = { ...mark, removed: true };
      break;
    case 'mark.restored':
      next = setField(mark, 'removed', null);
      break;
    case 'mark.entry.updated':
      next = updateEntry(mark, event.data.entry, (e) => applyChanges(e, event.data, ['entry']));
      break;
    case 'mark.entry.removed':
      next = updateEntry(mark, event.data.entry, (e) => ({ ...e, removed: true }));
      break;
    case 'mark.entry.restored':
      next = updateEntry(mark, event.data.entry, (e) => setField(e, 'removed', null));
      break;
  }
  if (!next) {
    issue(draft, event, 'missingTarget');
    return;
  }
  putMark(draft, next, index);
}

/** Apply one event to a draft in place. `index` = keep indexes up to date. */
function applyTo(draft: Snapshot, raw: MaptaEvent, index: boolean): void {
  const event = raw as KnownEvent;
  switch (event.type) {
    case 'node.created':
    case 'node.updated':
    case 'node.moved':
    case 'node.type':
    case 'node.status':
    case 'node.removed':
    case 'node.restored':
      applyNodeEvent(draft, event, index);
      return;
    case 'mark.planned':
    case 'mark.entry.added':
    case 'mark.updated':
    case 'mark.removed':
    case 'mark.restored':
    case 'mark.entry.updated':
    case 'mark.entry.removed':
    case 'mark.entry.restored':
      applyMarkEvent(draft, event, index);
      return;
    case 'doc.created':
    case 'doc.updated':
      // The event carries the whole front matter: it replaces the previous one.
      draft.docs[event.target] = { ...event.data, id: event.target };
      return;
    case 'attachment.added':
      draft.attachments[event.target] = { ...event.data, id: event.target };
      return;
    case 'attachment.removed': {
      const attachment = draft.attachments[event.target];
      if (attachment) draft.attachments[event.target] = { ...attachment, removed: true };
      else issue(draft, event, 'missingTarget');
      return;
    }
    case 'day.updated':
      draft.days[event.data.date] = { ...event.data };
      return;
    default:
      // Unknown and `x-…` types are skipped (SPEC 10.3).
      return;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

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
  /** The log, for what only it knows (when a node became `leading`). */
  events?: readonly MaptaEvent[];
}): Snapshot {
  const draft = emptySnapshot();
  for (const node of parts.nodes ?? []) draft.byId[node.id] = node;
  for (const mark of parts.marks ?? []) draft.marks[mark.id] = mark;
  for (const doc of parts.docs ?? []) draft.docs[doc.id] = doc;
  for (const a of parts.attachments ?? []) draft.attachments[a.id] = a;
  for (const day of parts.days ?? []) draft.days[day.date] = day;
  draft.texts = { ...parts.texts };
  rebuildIndexes(draft);
  draft.typeChanges = typeChangesOf(parts.events ?? []);
  return draft;
}

/** Every node's changes of type, from `node.type` events in log order. */
export function typeChangesOf(events: readonly MaptaEvent[]): Record<Id, TypeChange[]> {
  const changes: Record<Id, TypeChange[]> = {};
  for (const event of sortEvents(events)) {
    if (event.type !== 'node.type') continue;
    const { from, to } = event.data;
    (changes[event.target] ??= []).push({ at: event.at, from, to });
  }
  return changes;
}

/** Copy of the snapshot with more text bodies (documents, day notes). */
export function withTexts(snapshot: Snapshot, texts: Readonly<Record<string, string>>): Snapshot {
  return { ...snapshot, texts: { ...snapshot.texts, ...texts } };
}

/**
 * Apply one event; returns a new snapshot, the input is not changed.
 * Unknown event types are skipped. A `node.moved` that would create a cycle
 * is skipped and recorded in `issues` (SPEC 11, rule 5).
 */
export function apply(snapshot: Snapshot, event: MaptaEvent): Snapshot {
  const draft = draftOf(snapshot);
  applyTo(draft, event, true);
  return draft;
}

/** Apply several events in the given order; returns a new snapshot. */
export function applyAll(snapshot: Snapshot, events: readonly MaptaEvent[]): Snapshot {
  const draft = draftOf(snapshot);
  for (const event of events) applyTo(draft, event, true);
  return draft;
}

/**
 * Rebuild the snapshot from a log, ordered by `(hlc, device, id)`.
 * Objects in `seed` that no event touches are kept as they are (SPEC 10.4).
 */
export function replay(events: readonly MaptaEvent[], seed?: Snapshot): Snapshot {
  const draft = draftOf(seed ?? emptySnapshot());
  draft.issues = [];
  for (const event of sortEvents(events)) applyTo(draft, event, false);
  rebuildIndexes(draft);
  return draft;
}

/**
 * Replay with a callback after each event, given the snapshot at that point
 * (indexes up to date). The snapshot passed to the callback is only valid
 * during the call. For views that need history, such as progress changes.
 */
export function replayEach(
  events: readonly MaptaEvent[],
  onEvent: (snapshot: Snapshot, event: MaptaEvent) => void,
): Snapshot {
  const draft = emptySnapshot();
  for (const event of sortEvents(events)) {
    applyTo(draft, event, true);
    onEvent(draft, event);
  }
  return draft;
}

/** Order of the log: `(hlc, device, id)`. */
export function compareEvents(a: MaptaEvent, b: MaptaEvent): number {
  if (a.hlc !== b.hlc) return a.hlc < b.hlc ? -1 : 1;
  if (a.device !== b.device) return a.device < b.device ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Sorted copy of the log. */
export function sortEvents(events: readonly MaptaEvent[]): MaptaEvent[] {
  return [...events].sort(compareEvents);
}
