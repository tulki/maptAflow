/** Identifiers, mark IDs and sibling order keys (SPEC 4.1, 4.5, 7.1). */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { v5 as uuidv5, v7 as uuidv7 } from 'uuid';
import { MARK_ID_NAMESPACE, type Id, type LocalDate, type OrderKey } from './model';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** New UUIDv7 for nodes, entries, documents, attachments and events. */
export function newId(): Id {
  return uuidv7();
}

/** Derived mark ID: UUIDv5(MARK_ID_NAMESPACE, `"<nodeId>/<YYYY-MM-DD>"`) (SPEC 7.1). */
export function markId(nodeId: Id, date: LocalDate): Id {
  return uuidv5(`${nodeId}/${date}`, MARK_ID_NAMESPACE);
}

/** Canonical lowercase UUID. */
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Fractional index key strictly between `a` and `b`.
 * `null` for `a` = before the first; `null` for `b` = after the last.
 */
export function orderBetween(a: OrderKey | null, b: OrderKey | null): OrderKey {
  return generateKeyBetween(a, b);
}

/** `n` evenly spread keys strictly between `a` and `b`. */
export function orderKeysBetween(a: OrderKey | null, b: OrderKey | null, n: number): OrderKey[] {
  return generateNKeysBetween(a, b, n);
}

/** SHA-256 of the UTF-8 text, lowercase hex. Used for document and day-note bodies. */
export function textHash(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}
