/** Identifiers, mark IDs and sibling order keys (SPEC 4.1, 4.5, 7.1). */
import type { Id, LocalDate, OrderKey } from './model';

/** New UUIDv7 for nodes, entries, documents, attachments and events. */
export function newId(): Id {
  throw new Error('not implemented');
}

/** Derived mark ID: UUIDv5(MARK_ID_NAMESPACE, `"<nodeId>/<YYYY-MM-DD>"`) (SPEC 7.1). */
export function markId(nodeId: Id, date: LocalDate): Id {
  throw new Error('not implemented');
}

/** Canonical lowercase UUID. */
export function isUuid(value: string): boolean {
  throw new Error('not implemented');
}

/**
 * Fractional index key strictly between `a` and `b`.
 * `null` for `a` = before the first; `null` for `b` = after the last.
 */
export function orderBetween(a: OrderKey | null, b: OrderKey | null): OrderKey {
  throw new Error('not implemented');
}

/** `n` evenly spread keys strictly between `a` and `b`. */
export function orderKeysBetween(a: OrderKey | null, b: OrderKey | null, n: number): OrderKey[] {
  throw new Error('not implemented');
}

/** SHA-256 of the UTF-8 text, lowercase hex. Used for document and day-note bodies. */
export function textHash(text: string): string {
  throw new Error('not implemented');
}
