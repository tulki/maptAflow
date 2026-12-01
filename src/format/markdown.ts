/** Markdown: export for AI (TZ §4.4) and document files with front matter (SPEC 8.1). */
import type { Id, LocalDate, Node, NodeType, Snapshot, Status } from '../core/model';
import { progress } from '../core/progress';
import { isDoneMark } from '../core/state';
import { parseRepeat } from '../core/todo';
import { children, goalOf, pathTo } from '../core/tree';

// ---------------------------------------------------------------------------
// Front matter
// ---------------------------------------------------------------------------

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

function parseScalar(raw: string): unknown {
  const value = raw.trim();
  if (value.startsWith('"') || value.startsWith('{') || value.startsWith('[')) {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  if (value === 'null' || value === '~' || value === '') return null;
  return value;
}

/** Split a Markdown file into YAML front matter fields and body. Only flat `key: value` lines. */
export function parseFrontMatter(text: string): { meta: Record<string, unknown>; body: string } {
  const match = FRONT_MATTER.exec(text);
  if (!match) return { meta: {}, body: text };
  const meta: Record<string, unknown> = {};
  for (const line of (match[1] as string).split(/\r?\n/)) {
    const m = /^([A-Za-z_][\w-]*):(.*)$/.exec(line);
    if (m) meta[m[1] as string] = parseScalar(m[2] as string);
  }
  return { meta, body: text.slice(match[0].length) };
}

function formatScalar(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  const plain = /^[^\s"'#:\-[\]{},&*!|>%@`][^\n#]*$/.test(text) && !/[:\s]$/.test(text);
  const looksLikeOther = /^(-?\d+(\.\d+)?|true|false|null|~)$/.test(text);
  return plain && !text.includes(': ') && !looksLikeOther ? text : JSON.stringify(text);
}

/** Markdown file with YAML front matter (flat fields; objects are written as JSON) and body. */
export function writeFrontMatter(meta: Record<string, unknown>, body: string): string {
  const lines = Object.entries(meta)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${formatScalar(value)}`);
  return `---\n${lines.join('\n')}\n---\n${body}`;
}

// ---------------------------------------------------------------------------
// Export for AI
// ---------------------------------------------------------------------------

/** Words of the export. Russian by default; the UI may pass another language. */
export interface ExportLabels {
  goal: string;
  branch: string;
  path: string;
  criterion: string;
  why: string;
  progress: string;
  exported: string;
  leadingBranches: string;
  otherBranches: string;
  closed: string;
  empty: string;
  types: Record<Exclude<NodeType, 'goal'>, string>;
  weight: string;
  due: string;
  daily: string;
  days: Record<string, string>;
  marks: (count: number, last: LocalDate) => string;
  statuses: Record<Exclude<Status, 'active'>, string>;
  howToAnswer: string;
  answerRules: string[];
}

export const EXPORT_LABELS_RU: ExportLabels = {
  goal: 'Цель',
  branch: 'Ветка',
  path: 'Путь',
  criterion: 'Критерий',
  why: 'Зачем',
  progress: 'Счётчик',
  exported: 'Выгружено',
  leadingBranches: 'Ведущие ветки',
  otherBranches: 'Остальные ветки',
  closed: 'Закрытые гипотезы и провалы',
  empty: 'пока пусто',
  types: {
    note: 'папка',
    task: 'шаг',
    repeat: 'повторяемое',
    leading: 'ведущая',
    link: 'ссылка',
  },
  weight: 'вес',
  due: 'срок',
  daily: 'каждый день',
  days: { MO: 'пн', TU: 'вт', WE: 'ср', TH: 'чт', FR: 'пт', SA: 'сб', SU: 'вс' },
  marks: (count, last) => `отметок: ${count}, последняя ${last}`,
  statuses: { done: 'сделано', failed: 'не получилось', dropped: 'гипотеза закрыта' },
  howToAnswer: 'Как ответить',
  answerRules: [
    'Предлагай новые ноды, каждую отдельной строкой:',
    '`[new] под nX: название — тип`',
    'где `nX` — ID из списка выше, а тип — шаг, ведущая, повторяемое или папка.',
    'Не меняй и не удаляй существующие ноды.',
  ],
};

export interface ExportOptions {
  /** Date the export is made, shown in the header. */
  today: LocalDate;
  labels?: ExportLabels;
}

interface ExportContext {
  snapshot: Snapshot;
  labels: ExportLabels;
  shortIds: Map<Id, string>;
}

/** Visible children of a node. */
function visibleChildren(snapshot: Snapshot, id: Id): Node[] {
  return children(snapshot, id).filter((n) => !n.removed);
}

const isClosed = (node: Node) => node.type !== 'link' && node.status !== 'active';
const isFailedOrDropped = (node: Node) =>
  node.type !== 'link' && (node.status === 'failed' || node.status === 'dropped');

/** Short IDs `n1…` in depth-first order of visible nodes, starting at the root of the export. */
function assignShortIds(snapshot: Snapshot, rootId: Id): Map<Id, string> {
  const ids = new Map<Id, string>();
  const visit = (id: Id) => {
    ids.set(id, `n${ids.size + 1}`);
    for (const child of visibleChildren(snapshot, id)) if (!ids.has(child.id)) visit(child.id);
  };
  visit(rootId);
  return ids;
}

function scheduleText(rule: string | undefined, labels: ExportLabels): string | undefined {
  if (!rule) return undefined;
  const parsed = parseRepeat(rule);
  if (!parsed) return rule;
  if (parsed.freq === 'DAILY') return labels.daily;
  return parsed.days.map((d) => labels.days[d] ?? d).join(', ');
}

function marksText(ctx: ExportContext, node: Node): string | undefined {
  const done = (ctx.snapshot.marksByNode[node.id] ?? [])
    .map((id) => ctx.snapshot.marks[id])
    .filter((m) => m !== undefined && !m.removed && isDoneMark(m))
    .map((m) => m!.date)
    .sort();
  const last = done[done.length - 1];
  return last ? ctx.labels.marks(done.length, last) : undefined;
}

/** `n3 · Title · type, details · status`. */
function describe(ctx: ExportContext, node: Node): string {
  const { labels } = ctx;
  const parts: string[] = [ctx.shortIds.get(node.id) ?? '?', node.title];
  if (node.type !== 'goal') {
    const details = [labels.types[node.type]];
    if (node.type === 'leading') details.push(`${labels.weight} ${node.weight ?? 1}`);
    if (node.type === 'repeat') {
      const schedule = scheduleText(node.repeat, labels);
      if (schedule) details.push(schedule);
    }
    if (node.type === 'task' && node.due) details.push(`${labels.due} ${node.due}`);
    const marks = marksText(ctx, node);
    if (marks) details.push(marks);
    parts.push(details.join(', '));
  }
  if (isClosed(node) && node.type !== 'link') parts.push(labels.statuses[node.status as 'done']);
  return parts.join(' · ');
}

/** Tree lines of `node` and its open-path descendants; failed/dropped branches are collected apart. */
function branchLines(ctx: ExportContext, node: Node, depth: number, closed: Node[]): string[] {
  if (isFailedOrDropped(node)) {
    closed.push(node);
    return [];
  }
  const lines = [`${'  '.repeat(depth)}- ${describe(ctx, node)}`];
  if (node.notes) lines.push(`${'  '.repeat(depth + 1)}> ${node.notes.replace(/\n/g, ' ')}`);
  for (const child of visibleChildren(ctx.snapshot, node.id)) {
    lines.push(...branchLines(ctx, child, depth + 1, closed));
  }
  return lines;
}

function containsLeading(snapshot: Snapshot, node: Node): boolean {
  if (node.type === 'leading') return true;
  return visibleChildren(snapshot, node.id).some((c) => containsLeading(snapshot, c));
}

/**
 * Goal or branch as Markdown for an AI: criterion and progress on top,
 * leading and other branches separately, closed hypotheses with reasons,
 * short IDs `n1…`, breadcrumbs for a sub-tree, and the `[new] под nX: …`
 * instruction for answers. Hidden nodes are left out.
 */
export function exportMarkdown(snapshot: Snapshot, nodeId: Id, options: ExportOptions): string {
  const labels = options.labels ?? EXPORT_LABELS_RU;
  const root = snapshot.byId[nodeId];
  if (!root) throw new Error(`No node ${nodeId}`);
  const ctx: ExportContext = { snapshot, labels, shortIds: assignShortIds(snapshot, nodeId) };
  const goal = goalOf(snapshot, nodeId);
  const out: string[] = [];

  if (goal) {
    out.push(`# ${labels.goal}: ${goal.title}`, '');
    out.push(`- ${labels.criterion}: ${goal.criterion}`);
    if (goal.why) out.push(`- ${labels.why}: ${goal.why}`);
    out.push(`- ${labels.progress}: ${progress(snapshot, goal.id)} / ${goal.target}`);
    if (goal.status !== 'active') out.push(`- ${labels.statuses[goal.status]}`);
  } else {
    out.push(`# ${root.title}`);
  }
  out.push(`- ${labels.exported}: ${options.today}`, '');

  if (root.id !== goal?.id) {
    const crumbs = pathTo(snapshot, nodeId).map((n) => n.title);
    out.push(`## ${labels.branch}: ${describe(ctx, root)}`, '');
    out.push(`${labels.path}: ${crumbs.join(' › ')}`, '');
    if (root.notes) out.push(`> ${root.notes.replace(/\n/g, ' ')}`, '');
  } else {
    out.push(`(${ctx.shortIds.get(root.id)} — ${labels.goal.toLowerCase()})`, '');
  }

  const closed: Node[] = [];
  const top = visibleChildren(snapshot, nodeId);
  const leading = top.filter((n) => containsLeading(snapshot, n));
  const other = top.filter((n) => !containsLeading(snapshot, n));
  for (const [title, nodes] of [
    [labels.leadingBranches, leading],
    [labels.otherBranches, other],
  ] as const) {
    const lines = nodes.flatMap((n) => branchLines(ctx, n, 0, closed));
    out.push(`## ${title}`, '', ...(lines.length > 0 ? lines : [`_${labels.empty}_`]), '');
  }

  if (closed.length > 0) {
    out.push(`## ${labels.closed}`, '');
    for (const node of closed) {
      const reason = node.type !== 'link' && node.reason ? `: «${node.reason}»` : '';
      out.push(`- ${describe(ctx, node)}${reason}`);
    }
    out.push('');
  }

  out.push(`## ${labels.howToAnswer}`, '', ...labels.answerRules, '');
  return out.join('\n');
}
