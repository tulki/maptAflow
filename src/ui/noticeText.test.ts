import { describe, expect, it } from 'vitest';
import { noticeText } from './noticeText';

const title = (id: string) => `«${id}»`;

describe('notice text', () => {
  it('words every kind', () => {
    expect(noticeText({ kind: 'reopened', nodes: ['a', 'b'] }, title)).toBe(
      'Снова открыты: «a», «b»',
    );
    expect(
      noticeText({ kind: 'closedAlong', node: 'a', open: ['b', 'c'], canMoveUp: true }, title),
    ).toBe('Вместе закрыто: 2');
    expect(noticeText({ kind: 'leadingNotCounted', node: 'a', leading: ['b'] }, title)).toMatch(
      /^Внутри 1 открытый результат/,
    );
    expect(noticeText({ kind: 'removed', node: 'a' }, title)).toBe('Удалено: «a»');
    expect(noticeText({ kind: 'saveFailed', message: 'x' }, title)).toMatch(/^Не получилось/);
    const summary = {
      added: 3,
      conflicts: 0,
      cycles: 1,
      violations: 0,
      removedWithNewContent: [],
      fileIssues: 2,
    };
    expect(noticeText({ kind: 'merged', summary }, title)).toBe(
      'Копия загружена: добавлено 3 события, конфликтов: 0. Пропущено переносов по кругу: 1. В файле пропущено записей: 2.',
    );
  });
});
