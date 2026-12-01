/** Markdown: export for AI (TZ §4.4) and document files with front matter (SPEC 8.1). */
import type { Id, LocalDate, Node, Snapshot, Status, Weekday } from '../core/model';
import { progress } from '../core/progress';
import { isDoneMark } from '../core/state';
import { addDays, localDateOf } from '../core/time';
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
  criterion: string;
  progress: (points: number, target: number, created: LocalDate) => string;
  why: string;
  legend: string;
  tree: string;
  /** Goal status after the progress line, for a closed goal. */
  goalStatus: Record<Exclude<Status, 'active'>, string>;
  leading: (weight: number) => string;
  repeat: string;
  daily: string;
  days: Record<Weekday, string>;
  marked: (days: number) => string;
  link: string;
  due: (date: LocalDate) => string;
  doneLeading: (count: number, titles: string[]) => string;
  tried: string;
  closedAs: Record<'failed' | 'dropped', string>;
  documents: string;
  docKinds: Record<string, string>;
  untitled: string;
  photos: (count: number) => string;
  answer: string[];
}

export const EXPORT_LABELS_RU: ExportLabels = {
  goal: 'Цель',
  criterion: 'Критерий',
  progress: (points, target, created) => `Прогресс: ${points}/${target} · создана ${created}`,
  why: 'Зачем',
  legend:
    'Обозначения: [x] сделано, [ ] открыто, [!] не получилось, [-] гипотеза закрыта, ' +
    '(вед. +N) — ведущая, засчитывается в цель с весом N, (повтор) — повторяемая.',
  tree: 'Дерево',
  goalStatus: { done: 'достигнута', failed: 'не получилось', dropped: 'гипотеза закрыта' },
  leading: (weight) => `вед. +${weight}`,
  repeat: 'повтор',
  daily: 'каждый день',
  days: { MO: 'пн', TU: 'вт', WE: 'ср', TH: 'чт', FR: 'пт', SA: 'сб', SU: 'вс' },
  marked: (days) => `отмечено ${days} ${plural(days, 'день', 'дня', 'дней')} за последние 30`,
  link: 'ссылка',
  due: (date) => `срок ${date}`,
  doneLeading: (count, titles) => `Сделано ведущих: ${count} — ${titles.join(', ')}`,
  tried: 'Уже пробовали и не сработало',
  closedAs: { failed: 'не получилось', dropped: 'гипотеза закрыта' },
  documents: 'Документы',
  docKinds: { reference: 'справка', guide: 'инструкция', brief: 'бриф' },
  untitled: 'без названия',
  photos: (count) => `Фото: ${count} (не прикладываются)`,
  answer: [
    'Предлагай новые ветки строками вида:',
    '[new] под nX: название',
    'Не предлагай то, что уже есть в «Уже пробовали и не сработало».',
  ],
};

/** Russian plural form: 1 день, 2 дня, 5 дней. */
function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100;
  const units = n % 10;
  if (tens >= 11 && tens <= 14) return many;
  if (units === 1) return one;
  if (units >= 2 && units <= 4) return few;
  return many;
}

export interface ExportOptions {
  /** Date the export is made; "the last 30 days" end on it. */
  today: LocalDate;
  labels?: ExportLabels;
}

export interface MarkdownExport {
  markdown: string;
  /**
   * Short ID → node UUID for every `nX` in the text, `n1` included (the goal,
   * or the exported branch). Nodes without a short ID (folded done leading)
   * are not in it.
   */
  ids: Record<string, Id>;
}

/** Documents longer than this are listed by title only. */
const FULL_TEXT_LIMIT = 500;
const WEEK: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

const MARKERS: Record<Status, string> = {
  active: '[ ]',
  done: '[x]',
  failed: '[!]',
  dropped: '[-]',
};

interface ExportContext {
  snapshot: Snapshot;
  labels: ExportLabels;
  today: LocalDate;
  /** Short IDs of the nodes shown, in traversal order. */
  shortIds: Map<Id, string>;
  tried: Node[];
}

const visibleChildren = (snapshot: Snapshot, id: Id) =>
  children(snapshot, id).filter((n) => !n.removed);

const statusOf = (node: Node): Status => (node.type === 'link' ? 'active' : node.status);
const isTried = (node: Node) => statusOf(node) === 'failed' || statusOf(node) === 'dropped';
const isDoneLeading = (node: Node) => node.type === 'leading' && node.status === 'done';

/** `пн–пт` for a run of three or more days, `пн, ср, пт` otherwise. */
function scheduleText(rule: string | undefined, labels: ExportLabels): string | undefined {
  const parsed = rule ? parseRepeat(rule) : null;
  if (!parsed) return rule;
  if (parsed.freq === 'DAILY') return labels.daily;
  const indexes = WEEK.map((d, i) => (parsed.days.includes(d) ? i : -1)).filter((i) => i >= 0);
  const parts: string[] = [];
  for (let i = 0; i < indexes.length;) {
    let j = i;
    while (j + 1 < indexes.length && indexes[j + 1] === (indexes[j] as number) + 1) j++;
    const from = labels.days[WEEK[indexes[i] as number] as Weekday];
    const to = labels.days[WEEK[indexes[j] as number] as Weekday];
    if (j - i >= 2) parts.push(`${from}–${to}`);
    else
      for (let k = i; k <= j; k++) parts.push(labels.days[WEEK[indexes[k] as number] as Weekday]);
    i = j + 1;
  }
  return parts.join(', ');
}

/** Days with a done mark on the node within the 30 days ending `today`. */
function markedDays(ctx: ExportContext, node: Node): number {
  const from = addDays(ctx.today, -29);
  return (ctx.snapshot.marksByNode[node.id] ?? [])
    .map((id) => ctx.snapshot.marks[id])
    .filter((m) => m && !m.removed && isDoneMark(m) && m.date >= from && m.date <= ctx.today)
    .length;
}

/** `Title (вед. +1) — срок …` without marker and ID. */
function nodeText(ctx: ExportContext, node: Node): string {
  const { labels } = ctx;
  let text = node.title;
  if (node.type === 'leading') text += ` (${labels.leading(node.weight ?? 1)})`;
  if (node.type === 'repeat') {
    const schedule = scheduleText(node.repeat, labels);
    const head = schedule ? `${labels.repeat}: ${schedule}` : labels.repeat;
    text += ` (${head}; ${labels.marked(markedDays(ctx, node))})`;
  }
  if (node.type === 'link') text += ` (${labels.link})`;
  if (node.type === 'task' && node.due) text += ` — ${labels.due(node.due)}`;
  return text;
}

function shortId(ctx: ExportContext, node: Node): string {
  const existing = ctx.shortIds.get(node.id);
  if (existing) return existing;
  const id = `n${ctx.shortIds.size + 1}`;
  ctx.shortIds.set(node.id, id);
  return id;
}

/** Tree lines of the children of `parentId`; done leading collapse into one line. */
function childLines(ctx: ExportContext, parentId: Id, depth: number): string[] {
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  const doneLeading: Node[] = [];
  for (const child of visibleChildren(ctx.snapshot, parentId)) {
    if (isDoneLeading(child)) {
      doneLeading.push(child);
      continue;
    }
    if (isTried(child)) {
      // Listed apart with its reason; its branch is not shown.
      shortId(ctx, child);
      ctx.tried.push(child);
      continue;
    }
    lines.push(
      `${indent}- ${MARKERS[statusOf(child)]} [${shortId(ctx, child)}] ${nodeText(ctx, child)}`,
    );
    lines.push(...childLines(ctx, child.id, depth + 1));
  }
  if (doneLeading.length > 0) {
    const titles = doneLeading.map((n) => n.title);
    lines.push(`${indent}- [x] ${ctx.labels.doneLeading(doneLeading.length, titles)}`);
  }
  return lines;
}

/** Visible nodes of the exported branch, root included. */
function scope(snapshot: Snapshot, rootId: Id): Set<Id> {
  const ids = new Set<Id>([rootId]);
  const visit = (id: Id) => {
    for (const child of visibleChildren(snapshot, id)) {
      if (ids.has(child.id)) continue;
      ids.add(child.id);
      visit(child.id);
    }
  };
  visit(rootId);
  return ids;
}

function documentLines(ctx: ExportContext, inScope: Set<Id>): string[] {
  const { snapshot, labels } = ctx;
  const lines: string[] = [];
  const docs = Object.values(snapshot.docs)
    .filter((d) => inScope.has(d.node))
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  docs.forEach((doc, index) => {
    const kind = labels.docKinds[doc.kind] ?? doc.kind;
    const owner = snapshot.byId[doc.node];
    const target = ctx.shortIds.get(doc.node) ?? `«${owner?.title ?? doc.node}»`;
    lines.push(`- d${index + 1} (${kind}) к ${target}: «${doc.title ?? labels.untitled}»`);
    const body = (snapshot.texts[doc.hash] ?? '').trim();
    if (body !== '' && body.length < FULL_TEXT_LIMIT) {
      for (const line of body.split('\n')) lines.push(line === '' ? '  >' : `  > ${line}`);
    }
  });
  const photos = Object.values(snapshot.attachments).filter((a) => {
    if (a.removed || !a.media_type.startsWith('image/')) return false;
    if ('node' in a.owner) return inScope.has(a.owner.node);
    const mark = snapshot.marks[a.owner.mark];
    return mark !== undefined && !mark.removed && inScope.has(mark.node);
  }).length;
  if (photos > 0) lines.push(`- ${labels.photos(photos)}`);
  return lines;
}

/**
 * Goal or branch as Markdown for an AI (TZ §4.4): criterion and progress on
 * top, a legend, the tree with markers and short IDs `n1…` in traversal
 * order, done leading of one parent folded into one line, failed and dropped
 * branches apart with their reasons, documents, and the `[new] под nX`
 * instruction. Hidden nodes are left out. A branch starts with breadcrumbs.
 *
 * Returns the text and the table of short IDs, so that an AI answer
 * (`[new] под nX: …`) can be mapped back to nodes.
 */
export function exportMarkdown(
  snapshot: Snapshot,
  nodeId: Id,
  options: ExportOptions,
): MarkdownExport {
  const labels = options.labels ?? EXPORT_LABELS_RU;
  const root = snapshot.byId[nodeId];
  if (!root) throw new Error(`No node ${nodeId}`);
  const ctx: ExportContext = {
    snapshot,
    labels,
    today: options.today,
    shortIds: new Map(),
    tried: [],
  };
  const goal = goalOf(snapshot, nodeId);
  const isGoal = goal?.id === root.id;
  const out: string[] = [];

  // Header: the goal, or breadcrumbs to the branch.
  const crumbs = pathTo(snapshot, nodeId).map((n) => n.title);
  out.push(`# ${goal ? `${labels.goal}: ` : ''}${crumbs.join(' → ')}`);
  if (goal) {
    let progressLine = labels.progress(
      progress(snapshot, goal.id),
      goal.target,
      localDateOf(goal.created_at),
    );
    if (goal.status !== 'active') progressLine += ` · ${labels.goalStatus[goal.status]}`;
    out.push(`${labels.criterion}: ${goal.criterion}`, progressLine);
    if (goal.why) out.push(`${labels.why}: ${goal.why}`);
  }
  out.push('', labels.legend, '', `## ${labels.tree}`);

  if (isGoal) {
    ctx.shortIds.set(root.id, 'n1');
    out.push(...childLines(ctx, root.id, 0));
  } else {
    out.push(`- ${MARKERS[statusOf(root)]} [${shortId(ctx, root)}] ${nodeText(ctx, root)}`);
    out.push(...childLines(ctx, root.id, 1));
  }

  if (ctx.tried.length > 0) {
    out.push('', `## ${labels.tried}`);
    for (const node of ctx.tried) {
      const status = statusOf(node) as 'failed' | 'dropped';
      const reason = node.type !== 'link' && node.reason ? `: «${node.reason}»` : '';
      out.push(
        `- ${MARKERS[status]} [${shortId(ctx, node)}] ${node.title} — ${labels.closedAs[status]}${reason}`,
      );
    }
  }

  const docs = documentLines(ctx, scope(snapshot, nodeId));
  if (docs.length > 0) out.push('', `## ${labels.documents}`, ...docs);

  out.push('', '---', ...labels.answer, '');
  return {
    markdown: out.join('\n'),
    ids: Object.fromEntries([...ctx.shortIds].map(([id, short]) => [short, id])),
  };
}
