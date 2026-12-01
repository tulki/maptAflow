import { describe, expect, it } from 'vitest';
import { canGoOn, emptyDraft, parseTarget, stepTarget } from './newGoal';

describe('new goal questions', () => {
  it('goes on only with an answer', () => {
    const draft = emptyDraft();
    expect(canGoOn(draft, 0)).toBe(false);
    draft.title = 'Прочитать 100 книг';
    expect(canGoOn(draft, 0)).toBe(true);
    expect(canGoOn(draft, 1)).toBe(false);
    draft.criterion = '100 книг дочитаны';
    draft.target = 100;
    expect(canGoOn(draft, 1)).toBe(true);
    expect(canGoOn(draft, 2)).toBe(true);
    draft.target = 0;
    expect(canGoOn(draft, 1)).toBe(false);
  });

  it('keeps the counter a whole number from 1', () => {
    expect(stepTarget(1, -1)).toBe(1);
    expect(stepTarget(99, 1)).toBe(100);
    expect(parseTarget('12', 1)).toBe(12);
    expect(parseTarget('0', 5)).toBe(5);
    expect(parseTarget('2.5', 5)).toBe(5);
    expect(parseTarget('abc', 5)).toBe(5);
  });
});
