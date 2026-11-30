import { describe, expect, it } from 'vitest';
import * as commands from './core/commands';
import * as hlc from './core/hlc';
import * as ids from './core/ids';
import * as merge from './core/merge';
import * as model from './core/model';
import * as progress from './core/progress';
import * as reduce from './core/reduce';
import * as rules from './core/rules';
import * as state from './core/state';
import * as time from './core/time';
import * as todo from './core/todo';
import * as tree from './core/tree';
import * as markdown from './format/markdown';
import * as mapta from './format/mapta';
import * as schema from './format/schema';

// Milestone M0.6: the shared contracts exist before parallel work starts.
const contracts: Record<string, [Record<string, unknown>, string[]]> = {
  ids: [ids, ['newId', 'markId', 'orderBetween', 'textHash']],
  hlc: [hlc, ['initialClock', 'tick', 'observe', 'compare']],
  time: [time, ['timestampAt', 'localDateAt', 'addDays']],
  reduce: [reduce, ['emptySnapshot', 'apply', 'replay', 'snapshotFrom']],
  tree: [tree, ['children', 'ancestors', 'treeOf', 'goalOf']],
  state: [state, ['effectiveState', 'openDescendants', 'isDoneMark']],
  progress: [progress, ['progress', 'progressHistory']],
  rules: [rules, ['canMove', 'canSetType', 'canClose', 'canMark', 'allowedStatuses', 'validate']],
  commands: [
    commands,
    [
      'createGoal',
      'createNode',
      'rename',
      'editNotes',
      'editGoal',
      'setType',
      'setWeight',
      'setRepeat',
      'setDue',
      'move',
      'close',
      'reopen',
      'remove',
      'restore',
      'planToday',
      'markDone',
      'setToward',
      'removeEntry',
      'removeMark',
      'restoreEntry',
      'restoreMark',
      'attachPhoto',
      'editDayNote',
    ],
  ],
  todo: [todo, ['todoFor', 'nextStep']],
  merge: [merge, ['merge']],
  mapta: [mapta, ['readMapta', 'writeMapta']],
  schema: [schema, ['validateSchema']],
  markdown: [markdown, ['exportMarkdown']],
};

describe('contracts', () => {
  it.each(Object.entries(contracts))('%s exports its functions', (_, [mod, names]) => {
    for (const name of names) expect(typeof mod[name], name).toBe('function');
  });

  it('model exports the SPEC constants', () => {
    expect(model.MARK_ID_NAMESPACE).toBe('4f4caace-30a8-454b-8335-508af486346e');
    expect(model.NODE_TYPES).toEqual(['goal', 'note', 'task', 'repeat', 'leading', 'link']);
    expect(model.STATUSES).toEqual(['active', 'done', 'failed', 'dropped']);
  });
});
