/** Merging two copies (SPEC 11). */
import type { Id, KnownEvent, MaptaEvent } from './model';
import { replay, sortEvents } from './reduce';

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

/** Keys `"<object>:<field>"` of the fields an event sets. */
function fieldKeys(raw: MaptaEvent): string[] {
  const event = raw as KnownEvent;
  const t = event.target;
  switch (event.type) {
    case 'node.updated':
    case 'mark.updated':
      return Object.keys(event.data).map((f) => `${t}:${f}`);
    case 'node.moved':
      return [`${t}:parent`];
    case 'node.type':
      return [`${t}:type`];
    case 'node.status':
      return [`${t}:status`];
    case 'mark.entry.updated':
      return Object.keys(event.data)
        .filter((f) => f !== 'entry')
        .map((f) => `${t}/${event.data.entry}:${f}`);
    case 'doc.updated':
      return [`${t}:body`];
    case 'day.updated':
      return [`day/${t}:body`];
    default:
      return [];
  }
}

const REMOVALS = new Set(['node.removed', 'mark.removed']);
const NOT_CONTENT = new Set(['node.removed', 'node.restored', 'mark.removed', 'mark.restored']);

/** Objects a side removed, and objects a side gave new content to. */
function touches(events: readonly MaptaEvent[]): { removed: Set<Id>; content: Set<Id> } {
  const removed = new Set<Id>();
  const content = new Set<Id>();
  for (const raw of events) {
    const event = raw as KnownEvent;
    if (REMOVALS.has(event.type)) removed.add(event.target);
    else if (!NOT_CONTENT.has(event.type)) content.add(event.target);
    if (event.type === 'node.created' && event.data.parent) content.add(event.data.parent);
    if (event.type === 'node.moved' && event.data.to) content.add(event.data.to);
  }
  return { removed, content };
}

/** Union of `a` (local) and `b` (incoming). Merging the same copies twice gives the same result. */
export function merge(a: readonly MaptaEvent[], b: readonly MaptaEvent[]): MergeResult {
  const idsA = new Set(a.map((e) => e.id));
  const idsB = new Set(b.map((e) => e.id));
  const onlyA = a.filter((e) => !idsB.has(e.id));
  const onlyB = b.filter((e) => !idsA.has(e.id));

  const union = new Map<Id, MaptaEvent>();
  for (const event of [...a, ...b]) if (!union.has(event.id)) union.set(event.id, event);
  const events = sortEvents([...union.values()]);

  const fieldsA = new Set(onlyA.flatMap(fieldKeys));
  const conflicts = new Set(onlyB.flatMap(fieldKeys).filter((key) => fieldsA.has(key))).size;

  const removedWithNewContent: Id[] = [];
  if (onlyA.length > 0 && onlyB.length > 0) {
    const snapshot = replay(events);
    const sideA = touches(onlyA);
    const sideB = touches(onlyB);
    const isRemoved = (id: Id) => !!(snapshot.byId[id]?.removed || snapshot.marks[id]?.removed);
    const candidates = new Set([...sideA.removed, ...sideB.removed]);
    for (const id of candidates) {
      if (!isRemoved(id)) continue;
      const revivedByB = sideA.removed.has(id) && sideB.content.has(id);
      const revivedByA = sideB.removed.has(id) && sideA.content.has(id);
      if (revivedByA || revivedByB) removedWithNewContent.push(id);
    }
  }

  return { events, added: onlyB.length, conflicts, removedWithNewContent };
}
