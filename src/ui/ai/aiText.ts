/**
 * «Для ИИ» (simplified UI, item 13): a goal as plain text — the tree, then
 * every mark by date (date, пункт, time, line). Deleted пункты are left out
 * of the tree but keep their marks. Pure; tested in Node.
 */
import type { Id, MaptaEvent, Node, Snapshot } from '../../core/model';
import { progress } from '../../core/progress';
import { children } from '../../core/tree';
import { goalBadge } from '../goal/badge';
import { hasCounter, kindOf } from '../goal/look';
import { daysOf, lineText } from '../days/days';
import { shortTime } from '../format';
import { strings } from '../strings';

const t = strings.ai;

function nodeLine(snapshot: Snapshot, node: Node, counts: boolean): string {
  if (kindOf(node) !== 'result' || node.type !== 'leading') return node.title;
  const parts = [t.result];
  if (counts) parts.push(t.weight(node.weight ?? 1));
  if (node.status === 'done') parts.push(t.done);
  else if (node.status === 'failed') parts.push(t.failed(node.reason ?? ''));
  else if (node.status === 'dropped') parts.push(t.closed(node.reason ?? ''));
  return `${node.title} (${parts.join(', ')})`;
}

function treeLines(snapshot: Snapshot, parent: Id, depth: number, counts: boolean): string[] {
  const out: string[] = [];
  for (const child of children(snapshot, parent)) {
    if (child.removed) continue;
    out.push(`${'  '.repeat(depth)}- ${nodeLine(snapshot, child, counts)}`);
    out.push(...treeLines(snapshot, child.id, depth + 1, counts));
  }
  return out;
}

export function goalText(
  snapshot: Snapshot,
  goalId: Id,
  events: readonly MaptaEvent[] = [],
): string {
  const goal = snapshot.byId[goalId];
  if (!goal || goal.type !== 'goal') return '';
  const counts = hasCounter(snapshot, goalId);
  const out: string[] = [`${t.goal}: ${goal.title}`, `${t.criterion}: ${goal.criterion}`];
  if (counts)
    out.push(`${t.counter}: ${strings.badge.of(progress(snapshot, goalId), goal.target)}`);
  if (goal.why) out.push(`${t.why}: ${goal.why}`);
  const badge = goalBadge(snapshot, goalId);
  if (badge.kind === 'closed') {
    const reason = goal.reason ? ` — «${goal.reason}»` : '';
    out.push(`${t.state}: ${badge.text}${reason}`);
  }

  out.push('', t.tree);
  const tree = treeLines(snapshot, goalId, 0, counts);
  out.push(...(tree.length > 0 ? tree : [t.empty]));

  out.push('', t.marks);
  const days = daysOf(snapshot, goalId, events);
  if (days.length === 0) out.push(t.empty);
  for (const day of days) {
    out.push(day.date);
    for (const line of day.lines) {
      const title = line.own ? t.goalItself : line.removed ? t.removed(line.title) : line.title;
      const parts = [title, shortTime(line.at)];
      const text = lineText(line);
      if (text) parts.push(text.replace(/\s*\n\s*/g, ' / '));
      out.push(`- ${parts.join(' · ')}`);
    }
  }
  return `${out.join('\n')}\n`;
}
