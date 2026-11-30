import { describe, expect, it } from 'vitest';
import { isUuid, markId, newId, orderBetween, orderKeysBetween, textHash } from './ids';

describe('ids', () => {
  it('creates UUIDv7 that sort by creation time', () => {
    const a = newId();
    const b = newId();
    expect(isUuid(a)).toBe(true);
    expect(a[14]).toBe('7');
    expect(a < b).toBe(true);
  });

  it('derives the same mark ID for the same node and date on any device (SPEC 7.1)', () => {
    const node = '0193a5a0-0000-7000-8000-000000000003';
    const id = markId(node, '2026-11-30');
    expect(id).toBe(markId(node, '2026-11-30'));
    expect(id).not.toBe(markId(node, '2026-12-01'));
    expect(isUuid(id)).toBe(true);
    expect(id[14]).toBe('5');
  });

  it('rejects non-canonical UUIDs', () => {
    expect(isUuid('0193A5A0-0000-7000-8000-000000000003')).toBe(false);
    expect(isUuid('not-a-uuid')).toBe(false);
  });

  it('makes order keys that sort between their neighbours (SPEC 4.5)', () => {
    const first = orderBetween(null, null);
    const last = orderBetween(first, null);
    const middle = orderBetween(first, last);
    expect(first < middle && middle < last).toBe(true);
    const many = orderKeysBetween(first, last, 3);
    expect(many).toHaveLength(3);
    expect([...many].sort()).toEqual(many);
    expect(many.every((k) => k > first && k < last)).toBe(true);
  });

  it('hashes text with SHA-256', () => {
    expect(textHash('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(textHash('Привет')).toHaveLength(64);
  });
});
