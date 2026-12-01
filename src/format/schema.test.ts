import { describe, expect, it } from 'vitest';
import { validateSchema } from './schema';

const node = {
  id: '0193a5a0-0000-7000-8000-000000000001',
  parent: null,
  type: 'goal',
  title: 'Goal',
  status: 'active',
  order: 'a0',
  target: 1,
  criterion: 'c',
  created_at: '2026-11-30T12:00:00+05:00',
  updated_at: '2026-11-30T12:00:00Z',
};

describe('JSON Schemas', () => {
  it('accept valid objects and unknown fields', () => {
    expect(validateSchema('node', { ...node, 'x-new': 1 })).toEqual([]);
    expect(validateSchema('nodes', [node])).toEqual([]);
    expect(validateSchema('manifest', { format: 'mapta', version: '0.1' })).toEqual([]);
    expect(validateSchema('marks', [])).toEqual([]);
  });

  it('require status except on links, goal fields on goals, ref on links', () => {
    const { status: _s, ...noStatus } = node;
    expect(validateSchema('node', noStatus)).not.toEqual([]);
    expect(validateSchema('node', { ...node, target: undefined })).not.toEqual([]);
    const link = {
      ...node,
      type: 'link',
      parent: node.id,
      status: undefined,
      target: undefined,
      criterion: undefined,
    };
    expect(validateSchema('node', link)[0]?.message).toContain('ref');
    expect(validateSchema('node', { ...link, ref: node.id })).toEqual([]);
  });

  it('point at the broken field', () => {
    expect(validateSchema('node', { ...node, due: '30.11.2026' })).toEqual([
      { path: '/due', message: expect.stringContaining('pattern') },
    ]);
    expect(
      validateSchema('attachment', { id: node.id, owner: { node: node.id, mark: node.id } }),
    ).not.toEqual([]);
    expect(
      validateSchema('event', {
        id: node.id,
        at: node.created_at,
        hlc: '1.0',
        device: 'd',
        type: 't',
        target: 'x',
        data: {},
      })[0]?.path,
    ).toBe('/hlc');
  });
});
