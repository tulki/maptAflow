/**
 * «Вставить ответ»: new пункты from an AI's answer (contract:
 * docs/ai-format.md). Only adds: lines with a #код or with the title of an
 * existing child are anchors, the rest become new nodes under the nearest
 * line above with a smaller indent. Nothing existing is changed, moved,
 * closed, reopened or removed, and no marks are made. Pure; tested in Node.
 */
import type { Id, Node, Snapshot } from '../../core/model';
import { ancestors, children } from '../../core/tree';
import { hasCounter } from '../goal/look';
import { strings } from '../strings';
import { codeMatches, treeNodes } from './aiText';

const t = strings.ai;

/** One list line of the answer. */
export interface ReplyLine {
  /** Width of the indent; a tab counts as four spaces. Only compared, never divided. */
  indent: number;
  code?: string;
  title: string;
  /** «· результат» (or «· результат +N») after the title. */
  result: boolean;
}

const LIST = /^([ \t]*)(?:[-*•+]|\d+[.)])[ \t]+(.*)$/;
const MARKER = /^(?:[-*•+]|\d+[.)])[ \t]+/;
const CODE = /(^|\s)#([0-9a-f]{4,32})(?=\s|·|$)/i;
const HEADING = /^\s*#{1,6}\s/;
const FENCE = /^\s*(```|~~~)/;
const DASH = /^\s*-\s/;
const MAPTA = new RegExp(`^\\s*(\`\`\`|~~~)\\s*${t.fence}\\s*$`, 'i');

const width = (space: string) => [...space].reduce((n, c) => n + (c === '\t' ? 4 : 1), 0);

/** The words of a line without #, ** and a closing colon: «## **Дерево:**» → «дерево». */
const bare = (line: string) =>
  norm(
    line
      .replace(/\*\*/g, '')
      .replace(/^\s*#*\s*/, '')
      .replace(/:\s*$/, ''),
  );

/** «Почему так:» — a line that opens something else. */
const opens = (line: string) => /:\s*$/.test(line.replace(/\*\*/g, ''));

/**
 * The lines of the tree in an answer, in three tiers:
 * 1. a code block that holds a tree — ```mapta, or any other block with a
 *    line that has a #код or starts with «- » (the last such block, if there
 *    are several) — only its lines;
 * 2. else a «Дерево» heading (any number of #, bold or not, colon or not) —
 *    every non-empty line under it, up to the next heading, a line ending
 *    with a colon, or the end of its code block: an answer copied from a chat
 *    with the mouse keeps the indents but loses the markers;
 * 3. else every line with a list marker.
 * In tiers 1 and 2 list markers are optional and cut off.
 */
export function replyLines(text: string): ReplyLine[] {
  const lines = text.split(/\r?\n/);
  const out: ReplyLine[] = [];
  const block = codeBlocks(lines).findLast(
    (b) => MAPTA.test(b.fence) || b.lines.some((l) => DASH.test(l) || CODE.test(l)),
  );
  if (block) {
    for (const line of block.lines) {
      // A «## Дерево» copied into the block is not a пункт.
      if (HEADING.test(line) || bare(line) === norm(t.tree)) continue;
      bareLine(out, line);
    }
    return out;
  }
  const start = lines.findIndex((l) => bare(l) === norm(t.tree));
  if (start >= 0) {
    for (const line of lines.slice(start + 1)) {
      if (FENCE.test(line)) {
        if (out.length > 0) break;
        continue;
      }
      if (HEADING.test(line) || opens(line)) break;
      bareLine(out, line);
    }
    return out;
  }
  for (const line of lines) {
    const m = LIST.exec(line);
    if (m && !FENCE.test(line)) push(out, m[1] ?? '', m[2] ?? '');
  }
  return out;
}

/** The code blocks of a text: the opening fence and the lines inside. An unclosed one runs to the end. */
function codeBlocks(lines: string[]): { fence: string; lines: string[] }[] {
  const blocks: { fence: string; lines: string[] }[] = [];
  let open: { fence: string; lines: string[] } | undefined;
  for (const line of lines) {
    if (FENCE.test(line)) {
      if (open) {
        blocks.push(open);
        open = undefined;
      } else open = { fence: line, lines: [] };
    } else open?.lines.push(line);
  }
  if (open) blocks.push(open);
  return blocks;
}

/** A line of tiers 1 and 2: blank lines skipped, a list marker optional. */
function bareLine(out: ReplyLine[], line: string): void {
  if (line.trim() === '') return;
  const indent = /^[ \t]*/.exec(line)?.[0] ?? '';
  push(out, indent, line.slice(indent.length).replace(MARKER, ''));
}

function push(out: ReplyLine[], indent: string, text: string): void {
  let content = text.replace(/\*\*/g, '');
  const code = CODE.exec(content);
  if (code) content = content.replace(CODE, '$1');
  const [title = '', ...marks] = content.split('·');
  const item: ReplyLine = {
    indent: width(indent),
    title: title.trim(),
    result: marks.some((mark) => norm(mark).startsWith(t.result)),
  };
  if (code?.[2]) item.code = code[2].toLowerCase();
  if (item.title !== '' || item.code) out.push(item);
}

/** Titles are the same regardless of case and spaces at the ends. */
const norm = (title: string) => title.trim().toLowerCase();

/** Where a line belongs: an existing node, a node of this import, or nowhere. */
export type Place = { node: Id } | { key: number };

export interface NewNode {
  key: number;
  parent: Place;
  title: string;
  type: 'task' | 'leading';
}

export type Skip =
  | { reason: 'unknown'; count: number }
  | { reason: 'closed' | 'noNest'; title: string; count: number };

export interface ImportPlan {
  add: NewNode[];
  skipped: Skip[];
}

type Target = (Place & { inResult: boolean }) | { skip: Skip };

/** Is the node or anything above it a result (a new one there would not count)? */
function resultAtOrAbove(snapshot: Snapshot, node: Node): boolean {
  return [node, ...ancestors(snapshot, node.id)].some((n) => n.type === 'leading');
}

/** What the answer adds to the goal, and the lines it leaves out. */
export function planImport(snapshot: Snapshot, goalId: Id, text: string): ImportPlan {
  const goal = snapshot.byId[goalId];
  const plan: ImportPlan = { add: [], skipped: [] };
  if (!goal || goal.type !== 'goal') return plan;
  const counts = hasCounter(snapshot, goalId);
  const live = treeNodes(snapshot, goalId).map(({ node }) => node);
  const unknown: Skip = { reason: 'unknown', count: 0 };
  const skips = new Map<string, Skip>();
  const skip = (reason: 'closed' | 'noNest', node: Node): Skip => {
    const key = `${reason}|${node.id}`;
    const found = skips.get(key) ?? { reason, title: node.title, count: 0 };
    skips.set(key, found);
    return found;
  };

  const root: Target = { node: goalId, inResult: false };
  const stack: { indent: number; target: Target }[] = [];
  for (const line of replyLines(text)) {
    while (stack.length > 0 && stack[stack.length - 1]!.indent >= line.indent) stack.pop();
    const parent = stack[stack.length - 1]?.target ?? root;
    const target = place(line, parent);
    if ('skip' in target) target.skip.count += 1;
    stack.push({ indent: line.indent, target });
  }

  function place(line: ReplyLine, parent: Target): Target {
    if ('skip' in parent) return parent;
    if (line.code) {
      const found = live.filter((n) => codeMatches(n.id, line.code!));
      const node = found.length === 1 ? found[0]! : undefined;
      return node
        ? { node: node.id, inResult: resultAtOrAbove(snapshot, node) }
        : { skip: unknown };
    }
    // The same title under the same parent: that one, not a copy.
    const title = norm(line.title);
    if ('node' in parent) {
      const twin = children(snapshot, parent.node).find(
        (c) => !c.removed && norm(c.title) === title,
      );
      if (twin) return { node: twin.id, inResult: resultAtOrAbove(snapshot, twin) };
    }
    const twin = plan.add.find((n) => samePlace(n.parent, parent) && norm(n.title) === title);
    if (twin) return { key: twin.key, inResult: parent.inResult || twin.type === 'leading' };
    if ('node' in parent && parent.node !== goalId) {
      // A habit or a link holds nothing; adding under a closed node would reopen it (C6).
      const node = snapshot.byId[parent.node]!;
      if (node.type === 'repeat' || node.type === 'link') return { skip: skip('noNest', node) };
      if (node.status !== 'active') return { skip: skip('closed', node) };
    }
    const type = line.result && counts && !parent.inResult ? 'leading' : 'task';
    const added: NewNode = {
      key: plan.add.length,
      parent: 'node' in parent ? { node: parent.node } : { key: parent.key },
      title: line.title,
      type,
    };
    plan.add.push(added);
    return { key: added.key, inResult: parent.inResult || type === 'leading' };
  }

  if (unknown.count > 0) plan.skipped.push(unknown);
  plan.skipped.push(...skips.values());
  return plan;
}

function samePlace(a: Place, b: Place): boolean {
  return 'node' in a ? 'node' in b && a.node === b.node : 'key' in b && a.key === b.key;
}

/** «Добавится 3:», «под «Тренировки» — Интервалы, Темп», then what was left out. */
export function previewLines(snapshot: Snapshot, plan: ImportPlan): string[] {
  const out: string[] = [];
  if (plan.add.length === 0) out.push(t.nothingNew);
  else {
    out.push(t.willAdd(plan.add.length));
    const groups = new Map<string, { parent: string; titles: string[] }>();
    for (const n of plan.add) {
      const id = 'node' in n.parent ? n.parent.node : `new:${n.parent.key}`;
      const parent =
        'node' in n.parent
          ? (snapshot.byId[n.parent.node]?.title ?? '')
          : (plan.add[n.parent.key]?.title ?? '');
      const group = groups.get(id) ?? { parent, titles: [] };
      group.titles.push(n.title);
      groups.set(id, group);
    }
    for (const g of groups.values()) out.push(t.under(g.parent, g.titles));
  }
  for (const s of plan.skipped) {
    if (s.reason === 'unknown') out.push(t.skippedUnknown(s.count));
    else if (s.reason === 'closed') out.push(t.skippedClosed(s.count, s.title));
    else out.push(t.skippedNoNest(s.count, s.title));
  }
  return out;
}
