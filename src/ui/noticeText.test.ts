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
      'Копия загружена, новое добавлено. Пропущено переносов из копии: 1 — иначе пункт оказался бы внутри самого себя. Часть файла не прочиталась: 2 записи пропущены.',
    );
  });

  it('shows no zero counts after a copy is loaded', () => {
    const quiet = {
      added: 0,
      conflicts: 4,
      cycles: 0,
      violations: 0,
      removedWithNewContent: [],
      fileIssues: 0,
    };
    expect(noticeText({ kind: 'merged', summary: quiet }, title)).toBe(
      'Копия загружена: нового в ней нет.',
    );
    const more = { ...quiet, added: 5, violations: 1, removedWithNewContent: ['a', 'b'] };
    expect(noticeText({ kind: 'merged', summary: more }, title)).toBe(
      'Копия загружена, новое добавлено. Требуют внимания: 1 — посмотри в «Данных». В копии есть новое для того, что здесь удалено: 2.',
    );
  });
});
