/**
 * Map layout (docs/design/v2 §5 «Карта», 1): the goal on the left, children
 * in columns by depth, siblings stacked, each parent centred on its
 * children. Space above results and habits is kept for the orbit of days.
 * Pure; tested in Node. World units are CSS pixels at 100%.
 */
import type { Id, Node, Snapshot } from '../../core/model';
import { children } from '../../core/tree';

/** Sizes of the layout; the map passes the ones of tokens.css (ui/map/theme.ts). */
export interface LayoutSizes {
  goalW: number;
  goalH: number;
  /** Results: the noticeable middle of the tree. */
  resultW: number;
  resultH: number;
  /** Steps, habits, links and the extra rows ("Сделано · N", "+ шаг"). */
  stepW: number;
  stepH: number;
  /** A folder is a group heading, lower than a step. */
  folderH: number;
  /** Space between columns. */
  colGap: number;
  /** Space between stacked rows. */
  rowGap: number;
  /** Kept above results and habits for the 7 dots of the orbit. */
  orbit: number;
  /** Kept above the next step for the "дальше" label. */
  label: number;
  /** Kept below a result for "1 из 3 внутри". */
  caption: number;
}

/** The values of tokens.css (theme.test.ts keeps them equal). */
export const SIZE: LayoutSizes = {
  goalW: 248,
  goalH: 104,
  resultW: 212,
  resultH: 46,
  stepW: 192,
  stepH: 36,
  folderH: 28,
  colGap: 56,
  rowGap: 16,
  orbit: 30,
  label: 22,
  caption: 16,
};

/** Width and height of a node by its type. */
export function sizeOf(sizes: LayoutSizes, node: Node, isRoot: boolean): { w: number; h: number } {
  if (isRoot && node.type === 'goal') return { w: sizes.goalW, h: sizes.goalH };
  if (node.type === 'leading') return { w: sizes.resultW, h: sizes.resultH };
  if (node.type === 'note') return { w: sizes.stepW, h: sizes.folderH };
  return { w: sizes.stepW, h: sizes.stepH };
}

export type MapItemKind = 'goal' | 'node' | 'done' | 'add' | 'input';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapItem extends Rect {
  /** Unique in the layout: the node ID, or `done:<parent>`, `add:<parent>`, `input:<parent>`. */
  key: string;
  kind: MapItemKind;
  /** The node, for `goal` and `node`. */
  id?: Id;
  /** Key of the item it hangs from; none for the root. */
  parent?: string;
  depth: number;
  /** Results and habits: draw the orbit of days above. */
  orbit: boolean;
  /** Result with steps inside: a caption below. */
  caption: boolean;
  /** For `done`: the folded results and whether they are shown. */
  ids?: Id[];
  open?: boolean;
}

export interface MapEdge {
  from: string;
  to: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MapLayout {
  items: MapItem[];
  byKey: Map<string, MapItem>;
  edges: MapEdge[];
  /** Child keys in order. */
  kids: Map<string, string[]>;
  /** Box of an item with everything below it, reserves included. */
  subtree: Map<string, Rect>;
  bounds: Rect;
}

export interface LayoutOptions {
  /** Parents whose "Сделано · N" is unfolded. */
  unfolded?: ReadonlySet<Id>;
  /** A "+ шаг" item after this parent's children. */
  addUnder?: Id;
  /** The inline input after this parent's children (replaces its "+ шаг"). */
  inputUnder?: Id;
  /** The next step of the goal: room for the "дальше" label. */
  next?: Id | null;
  /** Sizes by kind; the defaults are those of tokens.css. */
  sizes?: LayoutSizes;
}

interface Draft {
  key: string;
  kind: MapItemKind;
  id?: Id;
  parentKey?: string;
  depth: number;
  orbit: boolean;
  caption: boolean;
  ids?: Id[];
  open?: boolean;
  w: number;
  h: number;
  top: number;
  bottom: number;
  kids: Draft[];
  /** Height of the band this item and its subtree take. */
  band: number;
  /** The band without any "+ шаг" or input below: what the item is centred in. */
  core: number;
  /** From the top of the band to the first child. */
  offset: number;
}

const isFoldedDone = (n: Node) => n.type === 'leading' && n.status === 'done';

function hasStepsInside(snapshot: Snapshot, id: Id): boolean {
  return children(snapshot, id).some(
    (n) => !n.removed && (n.type === 'task' || n.type === 'leading'),
  );
}

function leaf(
  sizes: LayoutSizes,
  key: string,
  kind: MapItemKind,
  depth: number,
  parentKey: string,
  extra: Partial<Draft> = {},
): Draft {
  return {
    key,
    kind,
    depth,
    parentKey,
    orbit: false,
    caption: false,
    w: sizes.stepW,
    h: sizes.stepH,
    top: 0,
    bottom: 0,
    kids: [],
    band: 0,
    core: 0,
    offset: 0,
    ...extra,
  };
}

/** Lay out the tree of `rootId` (normally the goal). Hidden nodes are left out. */
export function layoutTree(snapshot: Snapshot, rootId: Id, options: LayoutOptions = {}): MapLayout {
  const sizes = options.sizes ?? SIZE;
  const seen = new Set<Id>();

  const build = (node: Node, depth: number, parentKey?: string): Draft => {
    seen.add(node.id);
    const isRoot = depth === 0;
    const kind: MapItemKind = isRoot && node.type === 'goal' ? 'goal' : 'node';
    // Open results and habits carry the orbit; closed ones have their path in history.
    const orbit = (node.type === 'leading' || node.type === 'repeat') && node.status === 'active';
    const caption = node.type === 'leading' && hasStepsInside(snapshot, node.id);
    const draft: Draft = {
      key: node.id,
      kind,
      id: node.id,
      depth,
      orbit,
      caption,
      ...sizeOf(sizes, node, isRoot),
      top: (orbit ? sizes.orbit : 0) + (options.next === node.id ? sizes.label : 0),
      bottom: caption ? sizes.caption : 0,
      kids: [],
      band: 0,
      core: 0,
      offset: 0,
    };
    if (parentKey !== undefined) draft.parentKey = parentKey;

    const kids = children(snapshot, node.id).filter((n) => !n.removed && !seen.has(n.id));
    const open = options.unfolded?.has(node.id) ?? false;
    const done = kids.filter(isFoldedDone);
    for (const kid of kids) {
      if (isFoldedDone(kid) && !open) continue;
      draft.kids.push(build(kid, depth + 1, node.id));
    }
    if (done.length > 0) {
      draft.kids.push(
        leaf(sizes, `done:${node.id}`, 'done', depth + 1, node.id, {
          ids: done.map((n) => n.id),
          open,
        }),
      );
    }
    if (options.inputUnder === node.id) {
      draft.kids.push(leaf(sizes, `input:${node.id}`, 'input', depth + 1, node.id));
    } else if (options.addUnder === node.id) {
      draft.kids.push(leaf(sizes, `add:${node.id}`, 'add', depth + 1, node.id));
    }
    return draft;
  };

  const root = snapshot.byId[rootId];
  const empty: MapLayout = {
    items: [],
    byKey: new Map(),
    edges: [],
    kids: new Map(),
    subtree: new Map(),
    bounds: { x: 0, y: 0, w: 0, h: 0 },
  };
  if (!root || root.removed) return empty;
  const tree = build(root, 0);

  // "+ шаг" and the input go after the real children and only add room below
  // them: selecting a node never moves it or its children.
  const isExtra = (d: Draft) => d.kind === 'add' || d.kind === 'input';
  const extraOf = (d: Draft) => (d.kids.some(isExtra) ? sizes.rowGap + sizes.stepH : 0);
  const stackOf = (kids: Draft[]) =>
    kids.reduce((sum, k, i) => sum + k.band + (i > 0 ? sizes.rowGap : 0), 0);

  // Bands: own slot, or the stacked bands of the children, whichever is taller.
  const measure = (d: Draft): number => {
    for (const k of d.kids) measure(k);
    const own = d.top + d.h + d.bottom;
    const main = d.kids.filter((k) => !isExtra(k));
    // Centre on the children as they are without extras, so that "+ шаг" appearing
    // anywhere below only adds room under it and never moves what is above.
    const coreStack = main.reduce((sum, k, i) => sum + k.core + (i > 0 ? sizes.rowGap : 0), 0);
    d.core = Math.max(own, coreStack);
    d.offset = (d.core - coreStack) / 2;
    d.band = Math.max(d.core, d.offset + stackOf(main)) + extraOf(d);
    return d.band;
  };
  measure(tree);

  // Columns: x of each depth from the widest item of the columns before it.
  const widths: number[] = [];
  const widen = (d: Draft) => {
    widths[d.depth] = Math.max(widths[d.depth] ?? 0, d.w);
    d.kids.forEach(widen);
  };
  widen(tree);
  const colX: number[] = [0];
  for (let i = 1; i < widths.length; i++) {
    colX[i] = (colX[i - 1] as number) + (widths[i - 1] as number) + sizes.colGap;
  }

  const items: MapItem[] = [];
  const byKey = new Map<string, MapItem>();
  const kidsOf = new Map<string, string[]>();
  const subtree = new Map<string, Rect>();
  const edges: MapEdge[] = [];

  const place = (d: Draft, bandTop: number): Rect => {
    const x = colX[d.depth] as number;
    // Centre the node (with its reserves) in its band, above any "+ шаг".
    const slot = d.top + d.h + d.bottom;
    const y = bandTop + (d.core - slot) / 2 + d.top;
    const item: MapItem = {
      key: d.key,
      kind: d.kind,
      x,
      y,
      w: d.w,
      h: d.h,
      depth: d.depth,
      orbit: d.orbit,
      caption: d.caption,
    };
    if (d.id !== undefined) item.id = d.id;
    if (d.parentKey !== undefined) item.parent = d.parentKey;
    if (d.ids) item.ids = d.ids;
    if (d.open !== undefined) item.open = d.open;
    items.push(item);
    byKey.set(item.key, item);

    let right = x + d.w;
    const main = d.kids.filter((k) => !isExtra(k));
    // Without children, "+ шаг" sits level with the node.
    let cursor = main.length > 0 ? bandTop + d.offset : y;
    const keys: string[] = [];
    for (const k of d.kids) {
      const box = place(k, cursor);
      right = Math.max(right, box.x + box.w);
      const child = byKey.get(k.key) as MapItem;
      edges.push({
        from: d.key,
        to: k.key,
        x1: x + d.w,
        y1: y + d.h / 2,
        x2: child.x,
        y2: child.y + child.h / 2,
      });
      keys.push(k.key);
      cursor += k.band + sizes.rowGap;
    }
    kidsOf.set(d.key, keys);
    const box = { x, y: bandTop, w: right - x, h: d.band };
    subtree.set(d.key, box);
    return box;
  };
  const bounds = place(tree, 0);

  return { items, byKey, edges, kids: kidsOf, subtree, bounds };
}

/** Control points of the soft curve between two items (cubic Bézier). */
export function curve(edge: MapEdge): [number, number, number, number, number, number] {
  const mid = (edge.x2 - edge.x1) / 2;
  return [edge.x1 + mid, edge.y1, edge.x2 - mid, edge.y2, edge.x2, edge.y2];
}

/** The item under a world point; items listed later win. */
export function hitTest(layout: MapLayout, x: number, y: number): MapItem | undefined {
  for (let i = layout.items.length - 1; i >= 0; i--) {
    const it = layout.items[i] as MapItem;
    if (x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h) return it;
  }
  return undefined;
}

/** Is `key` the item or below it? */
export function isInside(layout: MapLayout, key: string, ancestorKey: string): boolean {
  let current: string | undefined = key;
  while (current !== undefined) {
    if (current === ancestorKey) return true;
    current = layout.byKey.get(current)?.parent;
  }
  return false;
}
