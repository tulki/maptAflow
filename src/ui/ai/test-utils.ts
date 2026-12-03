/** Goals for the tests of «Для ИИ». */
import * as cmd from '../../core/commands';
import { World } from '../../core/test-utils';
import { nodeCodes, treeNodes } from './aiText';

/** The goal of docs/ai-format.md: a counter, results open, done and failed, marks. */
export function marathons() {
  const w = new World();
  const goal = w.goal('Пробежать 10 марафонов', 10, 'финиширую 10 официальных марафонов');
  w.run((c) => cmd.editGoal(c, goal, { why: 'доказать себе, что могу' }));
  const train = w.add(goal, 'task', 'Тренировки');
  const long = w.add(train, 'task', 'Длинные по субботам');
  const almaty = w.add(goal, 'leading', 'Алматы 2026');
  const tashkent = w.add(goal, 'leading', 'Ташкент 2027');
  const sochi = w.add(goal, 'leading', 'Сочи 2026');
  w.run((c) => cmd.setWeight(c, almaty, 3));
  w.run((c) => cmd.markDone(c, long, { date: '2026-11-29', note: '25 км' }));
  w.run((c) => cmd.markDone(c, train, { note: '12 км' }));
  w.advance(60);
  w.run((c) => cmd.markDone(c, train, { note: 'тяжело после перерыва' }));
  w.run((c) => cmd.markDone(c, train, {}));
  w.run((c) => cmd.markDone(c, goal, { date: '2025-12-31', note: 'решил' }));
  w.run((c) => cmd.close(c, almaty, 'done'));
  w.run((c) => cmd.close(c, sochi, 'failed', 'травма'));
  return { w, goal, train, long, almaty, tashkent, sochi };
}

/** «#код» of a node as the export writes it. */
export function codeOf(w: World, goal: string, id: string): string {
  const ids = treeNodes(w.snapshot, goal).map(({ node }) => node.id);
  return nodeCodes(ids).get(id)!;
}
