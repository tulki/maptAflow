/**
 * What may be done (TZ §6, model rules C, K, T, S) and invariant checks
 * (SPEC 6.7). Every refusal carries a code and a Russian message for the UI.
 */
import { markId } from './ids';
import {
  type ClosedStatus,
  type Id,
  type LocalDate,
  type Node,
  type NodeFields,
  type NodeType,
  type RepeatRule,
  type RuleCode,
  type RuleResult,
  type Snapshot,
  type TypeSpecificField,
  type Violation,
} from './model';
import { hasLeading, progress } from './progress';
import { isHidden } from './state';
import { isLocalDate } from './time';
import { parseRepeat } from './todo';
import { ancestors, children, descendants, goalOf } from './tree';

const OK: RuleResult = { ok: true };

function fail(code: RuleCode, message: string): RuleResult {
  return { ok: false, error: { code, message } };
}

const TYPE_NAMES: Record<NodeType, string> = {
  goal: 'цель',
  note: 'папка',
  task: 'шаг',
  repeat: 'привычка',
  leading: 'результат',
  link: 'ссылка',
};

const quote = (title: string) => `«${title}»`;

const notFound = () => fail('notFound', 'Пункт не найден.');

/** Which types may carry a type-specific field (SPEC 6.7, invariant 5). */
const FIELD_TYPES: Record<TypeSpecificField, NodeType> = {
  weight: 'leading',
  repeat: 'repeat',
  due: 'task',
  ref: 'link',
  target: 'goal',
  criterion: 'goal',
  why: 'goal',
};

const isPositiveInteger = (n: number) => Number.isInteger(n) && n >= 1;
const isBlank = (s: string | undefined) => s === undefined || s.trim() === '';

/** Closing statuses offered for a type (model C11). */
export function allowedStatuses(type: NodeType): ClosedStatus[] {
  switch (type) {
    case 'note':
    case 'repeat':
      return ['done', 'dropped'];
    case 'task':
    case 'leading':
    case 'goal':
      return ['done', 'failed', 'dropped'];
    case 'link':
      return [];
  }
}

/** Nearest `leading` among the node and its ancestors. */
function leadingAtOrAbove(snapshot: Snapshot, id: Id): Node | undefined {
  const node = snapshot.byId[id];
  if (node?.type === 'leading') return node;
  return ancestors(snapshot, id).find((a) => a.type === 'leading');
}

function liveNode(snapshot: Snapshot, id: Id): Node | RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  if (isHidden(snapshot, id)) {
    return fail('removed', `Пункт ${quote(node.title)} скрыт. Сначала восстановите его.`);
  }
  return node;
}

const isResult = (x: Node | RuleResult): x is RuleResult => 'ok' in x;

function checkTarget(target: number): RuleResult {
  return isPositiveInteger(target) ? OK : fail('badTarget', 'Счётчик цели — целое число от 1.');
}

/** `target ≥ 1` integer, non-empty title and criterion. */
export function canCreateGoal(input: {
  title: string;
  target: number;
  criterion: string;
}): RuleResult {
  if (isBlank(input.title)) return fail('emptyTitle', 'Напишите, к чему идёте.');
  if (isBlank(input.criterion)) {
    return fail('emptyCriterion', 'Напишите, как поймёте, что дошли.');
  }
  return checkTarget(input.target);
}

/** Parent exists, is not `repeat`; a `leading` gets no `leading` ancestor; not `goal`. */
export function canCreateNode(
  snapshot: Snapshot,
  parent: Id,
  type: NodeType,
  title: string,
): RuleResult {
  if (type === 'goal' || type === 'link') {
    return fail('typeNotAllowed', `Так нельзя создать: ${TYPE_NAMES[type]}.`);
  }
  if (isBlank(title)) return fail('emptyTitle', 'Напишите название.');
  const p = liveNode(snapshot, parent);
  if (isResult(p)) return p;
  if (p.type === 'repeat') {
    return fail('parentIsRepeat', `Внутрь привычки ${quote(p.title)} ничего не добавить.`);
  }
  if (type === 'leading') {
    const above = leadingAtOrAbove(snapshot, parent);
    if (above) {
      return fail(
        'leadingInsideLeading',
        `Внутри результата ${quote(above.title)} шаги засчитываются вместе с ним.`,
      );
    }
  }
  return OK;
}

/** Non-empty title. */
export function canRename(snapshot: Snapshot, id: Id, title: string): RuleResult {
  if (!snapshot.byId[id]) return notFound();
  return isBlank(title) ? fail('emptyTitle', 'Название не может быть пустым.') : OK;
}

/** Links in `moved` would point into, or be pointed at from, the tree of `destination`. */
function linksMeet(snapshot: Snapshot, moved: Node[], destinationGoal: Id | undefined): boolean {
  if (destinationGoal === undefined) return false;
  const movedIds = new Set(moved.map((n) => n.id));
  for (const node of moved) {
    if (node.type === 'link' && goalOf(snapshot, node.ref)?.id === destinationGoal) return true;
  }
  for (const node of Object.values(snapshot.byId)) {
    if (node.type !== 'link' || !movedIds.has(node.ref) || movedIds.has(node.id)) continue;
    if (goalOf(snapshot, node.id)?.id === destinationGoal) return true;
  }
  return false;
}

/** No cycle; not under `repeat`; no leading into leading; a goal does not move (S1). */
export function canMove(snapshot: Snapshot, id: Id, newParent: Id): RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  if (node.type === 'goal') {
    return fail('goalCannotMove', 'Цель — корень дерева, её нельзя перенести под другой пункт.');
  }
  const p = liveNode(snapshot, newParent);
  if (isResult(p)) return p;
  if (newParent === id || ancestors(snapshot, newParent).some((a) => a.id === id)) {
    return fail('cycle', `Нельзя перенести пункт ${quote(node.title)} внутрь самого себя.`);
  }
  if (p.type === 'repeat') {
    return fail('parentIsRepeat', `Внутрь привычки ${quote(p.title)} ничего не добавить.`);
  }
  const moved = [node, ...descendants(snapshot, id)];
  const above = leadingAtOrAbove(snapshot, newParent);
  if (above && moved.some((n) => n.type === 'leading')) {
    return fail(
      'leadingInsideLeading',
      `Внутри результата ${quote(above.title)} не может быть других результатов.`,
    );
  }
  if (linksMeet(snapshot, moved, goalOf(snapshot, newParent)?.id)) {
    return fail('linkSameTree', 'Ссылка должна вести в другое дерево.');
  }
  return OK;
}

/** S2: not to/from `goal`; a node with children not to `repeat`; K4. */
export function canSetType(snapshot: Snapshot, id: Id, type: NodeType): RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  if (node.type === 'goal' || type === 'goal') {
    return fail('goalTypeFixed', 'Цель остаётся целью: тип цели не меняется.');
  }
  if (node.type === 'link' || type === 'link') {
    return fail('typeNotAllowed', 'Ссылки пока не меняются в приложении.');
  }
  if (type === node.type) return OK;
  if (type === 'repeat' && children(snapshot, id).length > 0) {
    return fail('repeatWithChildren', 'Привычка — всегда лист, а внутри этого пункта что-то есть.');
  }
  if (type === 'leading') {
    const above = ancestors(snapshot, id).find((a) => a.type === 'leading');
    if (above) {
      return fail(
        'leadingInsideLeading',
        `Внутри результата ${quote(above.title)} шаги засчитываются вместе с ним.`,
      );
    }
    if (descendants(snapshot, id).some((d) => d.type === 'leading')) {
      return fail(
        'leadingContainsLeading',
        'Внутри уже есть результаты — они и засчитываются. Результат внутри результата не считается.',
      );
    }
  }
  return OK;
}

/** The node is done and would become `leading`: the UI asks "Count it?" first (K3). */
export function needsCountConfirmation(snapshot: Snapshot, id: Id, type: NodeType): boolean {
  const node = snapshot.byId[id];
  return (
    type === 'leading' &&
    !!node &&
    node.type !== 'leading' &&
    node.type !== 'link' &&
    node.status === 'done'
  );
}

function ofType(snapshot: Snapshot, id: Id, type: NodeType, field: string): Node | RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  if (node.type !== type) {
    return fail('fieldNotForType', `${field} бывает только у типа «${TYPE_NAMES[type]}».`);
  }
  return node;
}

/** `leading`, integer `n ≥ 1`. */
export function canSetWeight(snapshot: Snapshot, id: Id, n: number): RuleResult {
  const node = ofType(snapshot, id, 'leading', 'Вес');
  if (isResult(node)) return node;
  return isPositiveInteger(n) ? OK : fail('badWeight', 'Вес — целое число от 1.');
}

/** `repeat`; `null` clears; otherwise a supported RRULE subset (SPEC 6.5). */
export function canSetRepeat(snapshot: Snapshot, id: Id, rule: RepeatRule | null): RuleResult {
  const node = ofType(snapshot, id, 'repeat', 'Расписание');
  if (isResult(node)) return node;
  if (rule === null || parseRepeat(rule)) return OK;
  return fail('badRepeat', 'Расписание: каждый день или выбранные дни недели.');
}

/** `task`; `null` clears; otherwise a valid local date. */
export function canSetDue(snapshot: Snapshot, id: Id, due: LocalDate | null): RuleResult {
  const node = ofType(snapshot, id, 'task', 'Срок');
  if (isResult(node)) return node;
  return due === null || isLocalDate(due) ? OK : fail('badDate', 'Неверная дата.');
}

/** Goal fields: `target ≥ 1`, non-empty title and criterion. */
export function canEditGoal(
  snapshot: Snapshot,
  id: Id,
  changes: { title?: string; target?: number; criterion?: string },
): RuleResult {
  const node = ofType(snapshot, id, 'goal', 'Счётчик и критерий');
  if (isResult(node)) return node;
  if (changes.title !== undefined && isBlank(changes.title)) {
    return fail('emptyTitle', 'Напишите, к чему идёте.');
  }
  if (changes.criterion !== undefined && isBlank(changes.criterion)) {
    return fail('emptyCriterion', 'Напишите, как поймёте, что дошли.');
  }
  return changes.target === undefined ? OK : checkTarget(changes.target);
}

/**
 * Status allowed for the type (C11); reason required for `failed`/`dropped`
 * (D4); goal `done` only if progress ≥ target or no `leading` in the tree (C8).
 * Open `leading` inside do not block (C3).
 */
export function canClose(
  snapshot: Snapshot,
  id: Id,
  status: ClosedStatus,
  reason?: string,
): RuleResult {
  const node = liveNode(snapshot, id);
  if (isResult(node)) return node;
  if (node.type === 'link') {
    return fail('statusNotAllowed', 'У ссылки нет своего статуса.');
  }
  if (!allowedStatuses(node.type).includes(status)) {
    return fail('statusNotAllowed', `Так закрыть нельзя: ${TYPE_NAMES[node.type]}.`);
  }
  if (node.status !== 'active') {
    return fail('notActive', `Пункт ${quote(node.title)} уже закрыт. Сначала откройте его снова.`);
  }
  if ((status === 'failed' || status === 'dropped') && isBlank(reason)) {
    return fail('reasonRequired', 'Напишите почему — хватит одного слова.');
  }
  if (node.type === 'goal' && status === 'done' && hasLeading(snapshot, id)) {
    const points = progress(snapshot, id);
    if (points < node.target) {
      return fail(
        'goalNotReached',
        `Счётчик ${points}/${node.target}: цель ещё не достигнута. Можно изменить цель.`,
      );
    }
  }
  return OK;
}

/** Own status is not `active`. */
export function canReopen(snapshot: Snapshot, id: Id): RuleResult {
  const node = liveNode(snapshot, id);
  if (isResult(node)) return node;
  if (node.type === 'link') return fail('statusNotAllowed', 'У ссылки нет своего статуса.');
  return node.status === 'active'
    ? fail('alreadyActive', `Пункт ${quote(node.title)} и так открыт.`)
    : OK;
}

export function canRemove(snapshot: Snapshot, id: Id): RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  return node.removed ? fail('removed', `Пункт ${quote(node.title)} уже скрыт.`) : OK;
}

export function canRestore(snapshot: Snapshot, id: Id): RuleResult {
  const node = snapshot.byId[id];
  if (!node) return notFound();
  return node.removed ? OK : fail('notRemoved', `Пункт ${quote(node.title)} не скрыт.`);
}

/** Any node except `goal`, in any status, any date (T1, T6). */
export function canMark(snapshot: Snapshot, nodeId: Id, date: LocalDate): RuleResult {
  const node = liveNode(snapshot, nodeId);
  if (isResult(node)) return node;
  if (node.type === 'goal') {
    return fail('markOnGoal', 'Цель не отмечается — отмечайте шаги и привычки внутри неё.');
  }
  return isLocalDate(date) ? OK : fail('badDate', 'Неверная дата.');
}

/** Like `canMark`, and no mark for that node and date yet (T2). */
export function canPlan(snapshot: Snapshot, nodeId: Id, date: LocalDate): RuleResult {
  const result = canMark(snapshot, nodeId, date);
  if (!result.ok) return result;
  const mark = snapshot.marks[markId(nodeId, date)];
  if (mark && !mark.removed) return fail('alreadyPlanned', 'Уже есть на этот день.');
  return OK;
}

/** `toward` is never a `goal` (T9). `null` clears. */
export function canSetToward(snapshot: Snapshot, markId: Id, toward: Id | null): RuleResult {
  if (!snapshot.marks[markId]) return fail('notFound', 'Отметка не найдена.');
  return checkToward(snapshot, toward);
}

/** `toward` exists and is not a goal; `null` and `undefined` pass. */
export function checkToward(snapshot: Snapshot, toward: Id | null | undefined): RuleResult {
  if (toward === null || toward === undefined) return OK;
  const node = snapshot.byId[toward];
  if (!node) return notFound();
  if (node.type === 'goal') {
    return fail('towardGoal', 'Работа идёт на ветку цели, а не на саму цель.');
  }
  return OK;
}

// ---------------------------------------------------------------------------
// Invariants (SPEC 6.7, model D1–D7)
// ---------------------------------------------------------------------------

/** Every cycle in `parent` links, each reported once with its members. */
function findCycles(snapshot: Snapshot): Id[][] {
  const cycles: Id[][] = [];
  const done = new Set<Id>();
  for (const start of Object.keys(snapshot.byId)) {
    const path: Id[] = [];
    const onPath = new Set<Id>();
    let cursor: Id | null = start;
    while (cursor !== null && !done.has(cursor) && !onPath.has(cursor)) {
      path.push(cursor);
      onPath.add(cursor);
      cursor = snapshot.byId[cursor]?.parent ?? null;
    }
    if (cursor !== null && onPath.has(cursor)) {
      cycles.push(path.slice(path.indexOf(cursor)));
    }
    for (const id of path) done.add(id);
  }
  return cycles;
}

/** Invariant violations of the snapshot (SPEC 6.7, model D1–D7). Reported, never repaired. */
export function validate(snapshot: Snapshot): Violation[] {
  const violations: Violation[] = [];
  const add = (code: Violation['code'], ids: Id[], message: string) =>
    violations.push({ code, ids, message });

  for (const cycle of findCycles(snapshot)) {
    add('tree', cycle, 'Пункты ссылаются друг на друга по кругу.');
  }

  for (const node of Object.values(snapshot.byId)) {
    const fields = node as NodeFields;
    const title = quote(node.title);
    if (node.type === 'goal') {
      if (
        node.parent !== null ||
        typeof node.target !== 'number' ||
        !isPositiveInteger(node.target) ||
        isBlank(node.criterion)
      ) {
        add('goal', [node.id], `Цель ${title}: нужны корень, счётчик и критерий.`);
      }
    }
    if (node.type === 'repeat' && children(snapshot, node.id).length > 0) {
      add('repeatLeaf', [node.id], `Внутри привычки ${title} есть пункты.`);
    }
    if ((fields.status === 'failed' || fields.status === 'dropped') && isBlank(fields.reason)) {
      add('reason', [node.id], `У ${title} нет причины закрытия.`);
    }
    for (const [field, type] of Object.entries(FIELD_TYPES)) {
      if (fields[field as TypeSpecificField] !== undefined && node.type !== type) {
        add('fieldsByType', [node.id], `У ${title} лишнее поле «${field}».`);
      }
    }
    if (node.type === 'leading' && ancestors(snapshot, node.id).some((a) => a.type === 'leading')) {
      add('leadingInLeading', [node.id], `Результат ${title} внутри другого результата.`);
    }
    if (node.type === 'link') {
      const goal = goalOf(snapshot, node.id);
      if (goal && goal.id === goalOf(snapshot, node.ref)?.id) {
        add('linkSameTree', [node.id], `Ссылка ${title} ведёт в своё же дерево.`);
      }
    }
  }

  const byPair = new Map<string, Id[]>();
  for (const mark of Object.values(snapshot.marks)) {
    const key = `${mark.node}/${mark.date}`;
    byPair.set(key, [...(byPair.get(key) ?? []), mark.id]);
    const onGoal = [mark.node, mark.toward].some(
      (id) => id !== undefined && snapshot.byId[id]?.type === 'goal',
    );
    if (onGoal) add('markOnGoal', [mark.id], 'Отметка стоит на цели.');
  }
  for (const ids of byPair.values()) {
    if (ids.length > 1) add('oneMarkPerDay', ids, 'Две отметки на один пункт в один день.');
  }

  return violations;
}
