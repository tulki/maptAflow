/**
 * «Для ИИ»: a goal as text an AI reads without explanations (contract:
 * docs/ai-format.md). A short header, the goal, «## Дерево» with a #код on
 * every node, «## Дни» with every mark, newest first. Pure; tested in Node.
 */
import type { GoalNode, Id, LocalDate, Node, Snapshot, Timestamp } from '../../core/model';
import { countedEntries, countedNodes, occurrences, progress } from '../../core/progress';
import { localDateOf } from '../../core/time';
import { children } from '../../core/tree';
import { daysOf, lineText } from '../days/days';
import { hasCounter } from '../goal/look';
import { strings } from '../strings';

const t = strings.ai;

/** Two spaces a level, in the export and as the parser's default. */
export const INDENT = '  ';

/** The nodes of the tree as the export shows them: not deleted, in order, with depth. */
export function treeNodes(snapshot: Snapshot, goalId: Id): { node: Node; depth: number }[] {
  const out: { node: Node; depth: number }[] = [];
  const visit = (parent: Id, depth: number) => {
    for (const child of children(snapshot, parent)) {
      if (child.removed) continue;
      out.push({ node: child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit(goalId, 0);
  return out;
}

const compact = (id: Id) => id.replace(/-/g, '').toLowerCase();

/**
 * The #код of each id: its last 4 hex digits, longer for ids that share them
 * until they differ. The end of the id, not its start: a UUIDv7 starts with
 * the time it was made, so the nodes of one goal share their first digits.
 */
export function nodeCodes(ids: readonly Id[]): Map<Id, string> {
  const hex = new Map(ids.map((id) => [id, compact(id)]));
  const codes = new Map<Id, string>();
  for (const [id, h] of hex) {
    let length = Math.min(4, h.length);
    for (const [other, o] of hex) {
      if (other === id) continue;
      while (length < h.length && o.endsWith(h.slice(-length))) length += 1;
    }
    codes.set(id, h.slice(-length));
  }
  return codes;
}

/** Does the #код (as written, any case) name this id? */
export function codeMatches(id: Id, code: string): boolean {
  return compact(id).endsWith(code.toLowerCase());
}

/** «1 дек»; with the year when it is not this year's. */
function dateText(date: LocalDate, today?: LocalDate): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const short = strings.dates.short(month, day);
  return today && today.slice(0, 4) !== date.slice(0, 4) ? `${short} ${year}` : short;
}

/** «отпущено 14 окт: травма» (an older «Не вышло» too), «засчитано 22 сен» (an old «Готово»). */
function ended(
  word: string,
  node: { closed_at?: Timestamp; reason?: string },
  today?: LocalDate,
): string {
  const date = node.closed_at ? ` ${dateText(localDateOf(node.closed_at), today)}` : '';
  const reason = node.reason ? `: ${oneLine(node.reason)}` : '';
  return `${word}${date}${reason}`;
}

/** Days spent on each node itself (not below it): how many, and the last one. */
interface Spent {
  count: number;
  last: LocalDate;
}

function spentByNode(snapshot: Snapshot, goalId: Id): Map<Id, Spent> {
  const out = new Map<Id, Spent>();
  // Newest first: the first date seen is the last day.
  for (const day of daysOf(snapshot, goalId)) {
    for (const node of new Set(day.lines.map((l) => l.node))) {
      const spent = out.get(node) ?? { count: 0, last: day.date };
      spent.count += 1;
      out.set(node, spent);
    }
  }
  return out;
}

/** Results that count, with how many times each happened and when last. */
interface Tally {
  count: number;
  last?: LocalDate;
  weight: number;
  /** The entries that count: «(+N)» in «Дни». */
  entries: Set<Id>;
}

function tallies(snapshot: Snapshot, goalId: Id): Map<Id, Tally> {
  const out = new Map<Id, Tally>();
  for (const node of countedNodes(snapshot, goalId)) {
    if (node.type !== 'leading') continue;
    const counted = countedEntries(snapshot, node);
    // An old «Готово» without marks happened the day it was closed.
    const closed = node.status === 'done' && node.closed_at ? [localDateOf(node.closed_at)] : [];
    const last = [...counted.map((c) => c.date), ...closed].sort().at(-1);
    const tally: Tally = {
      count: occurrences(snapshot, node),
      weight: node.weight ?? 1,
      entries: new Set(counted.map((c) => c.entry.id)),
    };
    if (last) tally.last = last;
    out.set(node.id, tally);
  }
  return out;
}

function nodeLine(
  node: Node,
  code: string,
  counts: boolean,
  spent: Spent | undefined,
  tally: Tally | undefined,
  today: LocalDate,
): string {
  const parts = [`${node.title} #${code}`];
  if (node.type === 'leading') {
    const weight = node.weight ?? 1;
    if (counts) parts.push(weight === 1 ? t.result : t.resultWeight(weight));
    const word = t.nodeStatus[node.status];
    // With a counter an old «Готово» is said by «засчитано N» below.
    const said = counts && node.status === 'done';
    if (node.status !== 'active' && word && !said) parts.push(ended(word, node, today));
  }
  if (counts && node.type === 'leading') {
    // A result says how many times it happened, not how many days.
    if (tally) parts.push(t.resultCounted(tally.count, tally.last && dateText(tally.last, today)));
  } else if (spent) parts.push(t.nodeDays(spent.count, dateText(spent.last, today)));
  return parts.join(' · ');
}

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, '; ').trim();

/** One line a node a day: «1 дек — Тренировки: 12 км; тяжело». */
function dayLines(
  snapshot: Snapshot,
  goalId: Id,
  counted: Map<Id, Tally>,
  today?: LocalDate,
): string[] {
  const out: string[] = [];
  for (const day of daysOf(snapshot, goalId)) {
    const byNode = new Map<Id, { title: string; texts: string[]; added: number }>();
    for (const line of day.lines) {
      const title = line.removed ? t.removed(line.title) : line.title;
      const item = byNode.get(line.node) ?? { title, texts: [], added: 0 };
      // «Не вышло: причина» of a day; else the person's line.
      const text = line.kind === 'missed' ? lineText(line) : line.text;
      if (text) item.texts.push(oneLine(text));
      const tally = counted.get(line.node);
      if (tally && line.entry && tally.entries.has(line.entry)) item.added += tally.weight;
      byNode.set(line.node, item);
    }
    const date = dateText(day.date, today);
    for (const { title, texts, added } of byNode.values()) {
      const head = added > 0 ? `${date} — ${title} ${t.dayAdded(added)}` : `${date} — ${title}`;
      out.push(texts.length > 0 ? `${head}: ${texts.join('; ')}` : head);
    }
  }
  return out;
}

/**
 * The whole goal as text: the header (who the AI is here, how maptA looks
 * at a goal, what to do, how to read), the goal, the tree in a ```mapta
 * block, the days, how to answer, «Мой вопрос:». `today` is the date of
 * the export; dates of other years get their year.
 */
export function goalText(snapshot: Snapshot, goalId: Id, today: LocalDate): string {
  const goal = snapshot.byId[goalId];
  if (!goal || goal.type !== 'goal') return '';
  const counts = hasCounter(snapshot, goalId);
  const nodes = treeNodes(snapshot, goalId);
  const codes = nodeCodes(nodes.map(({ node }) => node.id));
  const spent = spentByNode(snapshot, goalId);
  const counted = counts ? tallies(snapshot, goalId) : new Map<Id, Tally>();
  const todayText = `${dateText(today)} ${today.slice(0, 4)}`;

  const out: string[] = [...t.header(counts, todayText), '', `# ${goal.title}`];
  out.push(...goalLines(snapshot, goal, counts, spent.get(goalId), today));

  out.push('', `## ${t.tree}`, `\`\`\`${t.fence}`);
  for (const { node, depth } of nodes) {
    const code = codes.get(node.id) ?? '';
    out.push(
      `${INDENT.repeat(depth)}- ${nodeLine(node, code, counts, spent.get(node.id), counted.get(node.id), today)}`,
    );
  }
  out.push('```');

  out.push('', `## ${t.days}`);
  const days = dayLines(snapshot, goalId, counted, today);
  out.push(...(days.length > 0 ? days : [t.daysEmpty]));

  out.push('', ...t.answerRules(counts), '', t.question, '');
  return out.join('\n');
}

function goalLines(
  snapshot: Snapshot,
  goal: GoalNode,
  counts: boolean,
  spent: Spent | undefined,
  today: LocalDate,
) {
  const out: string[] = [];
  const why = goal.why?.trim();
  if (why) out.push(`${t.why}: ${oneLine(why)}`);
  if (goal.criterion.trim()) out.push(`${t.criterion}: ${oneLine(goal.criterion)}`);
  if (spent) out.push(t.goalDays(spent.count, dateText(spent.last, today)));
  if (counts) {
    out.push(`${t.counter}: ${strings.badge.of(progress(snapshot, goal.id), goal.target)}`);
  }
  if (goal.status !== 'active') {
    out.push(`${t.status}: ${ended(t.goalStatus[goal.status] ?? goal.status, goal, today)}`);
  }
  return out;
}
