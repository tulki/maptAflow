import { describe, expect, it } from 'vitest';
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { normalize, searchItems, suggestions } from './search';

function world() {
  const w = new World();
  const marathon = w.goal('Первый марафон', 10);
  const prep = w.add(marathon, 'note', 'Подготовка');
  const shoes = w.add(prep, 'task', 'Подобрать кроссовки по стопе');
  const run = w.add(marathon, 'repeat', 'Пробежка');
  const done = w.add(marathon, 'task', 'Старые кроссовки');
  w.run((c) => cmd.close(c, done, 'done'));
  const books = w.goal('100 книг', 100);
  const yolka = w.add(books, 'task', 'Ёлка и КРОССОВКИ');
  const left = w.goal('Отпущенная');
  w.add(left, 'task', 'кроссовки там');
  w.run((c) => cmd.close(c, left, 'dropped', 'не сейчас'));
  return { w, marathon, prep, shoes, run, yolka, books };
}

describe('search for "Добавить на сегодня"', () => {
  it('normalizes case, ё and spaces', () => {
    expect(normalize('  Ёлка   И  ')).toBe('елка и');
  });

  it('finds open items of active goals with their path', () => {
    const { w, shoes, yolka } = world();
    expect(searchItems(w.snapshot, 'кроссовки', w.today)).toEqual([
      {
        id: shoes,
        title: 'Подобрать кроссовки по стопе',
        path: ['Первый марафон', 'Подготовка'],
        planned: false,
      },
      { id: yolka, title: 'Ёлка и КРОССОВКИ', path: ['100 книг'], planned: false },
    ]);
    expect(searchItems(w.snapshot, 'елка', w.today).map((f) => f.id)).toEqual([yolka]);
    expect(searchItems(w.snapshot, 'подготовка', w.today)).toEqual([]);
    expect(searchItems(w.snapshot, '   ', w.today)).toEqual([]);
    expect(searchItems(w.snapshot, 'о', w.today, 2)).toHaveLength(2);
  });

  it('says what is already planned', () => {
    const { w, shoes } = world();
    w.run((c) => cmd.planToday(c, shoes));
    expect(searchItems(w.snapshot, 'стопе', w.today)[0]?.planned).toBe(true);
  });

  it('suggests the next step of each goal until it is planned', () => {
    const { w, shoes, yolka } = world();
    expect(suggestions(w.snapshot, w.today).map((f) => f.id)).toEqual([shoes, yolka]);
    w.run((c) => cmd.planToday(c, yolka));
    expect(suggestions(w.snapshot, w.today).map((f) => f.id)).toEqual([shoes]);
  });
});
