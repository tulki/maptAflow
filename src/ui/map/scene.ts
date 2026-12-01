/**
 * Drawing the map with PixiJS (docs/design/v2 §5 «Карта»). Imperative and
 * browser-only; every decision about where things go lives in the pure
 * modules (`layout`, `orbit`, `camera`). Colours come from `tokens.css`.
 */
import {
  Application,
  CanvasTextMetrics,
  Container,
  CullerPlugin,
  extensions,
  Graphics,
  Text,
  TextStyle,
} from 'pixi.js';
import type { Id, LocalDate, Node, Snapshot } from '../../core/model';
import { strings } from '../strings';
import type { Camera } from './camera';
import { dashes, roundedRectPoints } from './dash';
import type { GoalBadge } from '../goal/badge';
import { isDimmed } from '../goal/tree';
import { curve, isInside, type MapItem, type MapLayout } from './layout';
import { DOT, orbitDots, type OrbitDay } from './orbit';

extensions.add(CullerPlugin);

/** Colours of the map, read from the CSS variables. */
export interface Palette {
  bg: number;
  surface: number;
  ink: number;
  ink2: number;
  line: number;
  control: number;
  control2: number;
  accent: number;
  accentSoft: number;
  done: number;
  doneSoft: number;
  signal: number;
  signalSoft: number;
  onAccent: number;
  goalBar: number;
}

const TOKENS: Record<keyof Palette, string> = {
  bg: '--bg',
  surface: '--surface',
  ink: '--ink',
  ink2: '--ink-2',
  line: '--line',
  control: '--control',
  control2: '--control-2',
  accent: '--accent',
  accentSoft: '--accent-soft',
  done: '--done',
  doneSoft: '--done-soft',
  signal: '--signal',
  signalSoft: '--signal-soft',
  onAccent: '--on-accent',
  goalBar: '--toast-action',
};

function readToken(style: CSSStyleDeclaration, name: string, depth = 0): number {
  const raw = style.getPropertyValue(name).trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  if (ref && depth < 5) return readToken(style, ref[1] as string, depth + 1);
  const hex = raw.replace('#', '');
  const full = hex.length === 3 ? hex.replace(/(.)/g, '$1$1') : hex;
  const value = Number.parseInt(full, 16);
  return Number.isNaN(value) ? 0 : value;
}

export function readPalette(el: Element = document.documentElement): Palette {
  const style = getComputedStyle(el);
  const out = {} as Palette;
  for (const [key, name] of Object.entries(TOKENS)) {
    out[key as keyof Palette] = readToken(style, name);
  }
  return out;
}

export interface SceneModel {
  layout: MapLayout;
  snapshot: Snapshot;
  today: LocalDate;
  next: Id | null;
  orbits: Map<string, OrbitDay[]>;
  /** "1 из 3 внутри" by item key. */
  captions: Map<string, string>;
  /** What the goal card writes under its title (ui/goal/badge.ts). */
  badge: GoalBadge;
}

export interface Overlay {
  selected?: string;
  hover?: string;
  focus?: string;
  drop?: { key: string; ok: boolean };
  drag?: { key: string; dx: number; dy: number };
}

const FONT = "'Inter Variable', Inter, system-ui, sans-serif";
const HEADING = "'Manrope Variable', Manrope, system-ui, sans-serif";
const RES = Math.min(4, (globalThis.devicePixelRatio || 1) * 2);
/** Largest cached map picture: sides within the GPU limit, area within 8 Mpx (32 MB). */
const CACHE_MAX_SIDE = 8192;
const CACHE_MAX_AREA = 8_000_000;
/** Below this zoom the words are not drawn: they would be smaller than 6px. */
export const LABEL_MIN_SCALE = 0.45;

const STAR = 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z';
const REPEAT = 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5';

export class MapScene {
  readonly app: Application;
  private readonly world = new Container();
  /** Edges, cards and words: cached as one texture while it fits (fast pans on weak GPUs). */
  private readonly content = new Container();
  private cachedScale = 0;
  private recacheTimer = 0;
  private contentState = '';
  private camScale = 1;
  private readonly edges = new Graphics();
  private readonly nodes = new Container();
  private readonly labels = new Container();
  /** The card being dragged, above every other card and word. */
  private readonly dragLayer = new Container();
  private readonly overlay = new Graphics();
  private readonly byKey = new Map<string, Container>();
  private readonly labelByKey = new Map<string, Container>();
  private frame = 0;
  private readonly fits = new Map<string, string>();
  private model?: SceneModel;
  private current: Overlay = {};

  private constructor(
    app: Application,
    private readonly palette: Palette,
  ) {
    this.app = app;
    this.content.addChild(this.edges, this.nodes, this.labels);
    this.world.addChild(this.content, this.dragLayer, this.overlay);
    app.stage.addChild(this.world);
    // Draw only when something changes: the map is still most of the time.
    app.ticker.stop();
  }

  static async create(host: HTMLElement, palette: Palette): Promise<MapScene> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      // Transparent: the dotted grid of the page shows through.
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: globalThis.devicePixelRatio || 1,
    });
    app.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(app.canvas);
    return new MapScene(app, palette);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.recacheTimer);
    this.app.destroy(true, { children: true, texture: true });
  }

  /** Draw on the next frame (once, however many changes come before it). */
  requestRender(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.app.render();
    });
  }

  /** After the host changed size. */
  resize(): void {
    this.app.resize();
    this.requestRender();
  }

  setCamera(cam: Camera): void {
    this.world.position.set(cam.x, cam.y);
    this.world.scale.set(cam.scale);
    this.camScale = cam.scale;
    // Words too small to read are not drawn (§5 «Карта», 9: 500 nodes stay smooth).
    const words = cam.scale >= LABEL_MIN_SCALE;
    if (this.labels.visible !== words) {
      this.labels.visible = words;
      this.touchContent();
    }
    // While zooming the cached picture is scaled; it is redrawn sharp once the zoom settles.
    if (
      Math.abs(Math.log(cam.scale / (this.cachedScale || cam.scale))) > 0.04 ||
      !this.cachedScale
    ) {
      this.scheduleRecache();
    }
    this.requestRender();
  }

  private scheduleRecache(): void {
    clearTimeout(this.recacheTimer);
    this.recacheTimer = window.setTimeout(() => this.recache(), 160);
  }

  private setCulling(on: boolean): void {
    for (const c of [...this.nodes.children, ...this.labels.children]) {
      c.cullable = on;
      // Shown again even if the last live frame left it culled.
      if (!on) c.culled = false;
    }
  }

  /** Cache the content as a texture at the current zoom when it fits in one texture. */
  private recache(): void {
    const box = this.model?.layout.bounds;
    if (!box || this.current.drag) return;
    const dpr = this.app.renderer.resolution;
    const res = this.camScale * dpr;
    const gl = (this.app.renderer as { gl?: WebGLRenderingContext }).gl;
    const maxSide = Math.min(CACHE_MAX_SIDE, gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096);
    const w = (box.w + 120) * res;
    const h = (box.h + 120) * res;
    const fits = Math.max(w, h) <= maxSide && w * h <= CACHE_MAX_AREA;
    this.content.cacheAsTexture(false);
    this.cachedScale = 0;
    // The cached picture must hold everything; culling is only for live drawing.
    this.setCulling(!fits);
    if (fits) {
      this.content.cacheAsTexture({ resolution: res, antialias: true });
      this.cachedScale = this.camScale;
    }
    this.requestRender();
  }

  /**
   * The content changed: draw it live and take a fresh picture once it settles
   * (new words get their textures on the first live frame).
   */
  private touchContent(): void {
    if (this.cachedScale) {
      this.content.cacheAsTexture(false);
      this.cachedScale = 0;
      this.setCulling(true);
    }
    this.scheduleRecache();
  }
  /** Rebuild every node from the model. */
  render(model: SceneModel): void {
    this.model = model;
    for (const child of this.dragLayer.removeChildren()) child.destroy({ children: true });
    for (const child of this.nodes.removeChildren()) child.destroy({ children: true });
    for (const child of this.labels.removeChildren()) child.destroy({ children: true });
    this.byKey.clear();
    this.labelByKey.clear();
    for (const item of model.layout.items) {
      const { shape, label } = this.drawItem(item, model);
      shape.cullable = true;
      label.cullable = true;
      this.nodes.addChild(shape);
      this.labels.addChild(label);
      this.byKey.set(item.key, shape);
      this.labelByKey.set(item.key, label);
    }
    this.drawEdges();
    this.contentState = '';
    this.touchContent();
    this.setOverlay(this.current);
  }

  setOverlay(overlay: Overlay): void {
    const wasDragging = this.current.drag !== undefined;
    this.current = overlay;
    const model = this.model;
    if (!model) return;
    // Dragging moves a card every frame: draw live, cache again on drop.
    if (overlay.drag && this.cachedScale) {
      this.content.cacheAsTexture(false);
      this.cachedScale = 0;
      this.setCulling(true);
    } else if (!overlay.drag && wasDragging) this.scheduleRecache();
    const state = `${overlay.focus ?? ''}|${overlay.drag ? `${overlay.drag.key}:${overlay.drag.dx}:${overlay.drag.dy}` : ''}`;
    const contentChanged = state !== this.contentState;
    this.contentState = state;
    const { layout, snapshot } = model;
    // The root of the view: the branch entered, or the goal (the first item).
    const viewRoot = layout.byKey.get(overlay.focus ?? '')?.id ?? layout.items[0]?.id;
    for (const [key, c] of this.byKey) {
      const item = layout.byKey.get(key) as MapItem;
      const outside = overlay.focus !== undefined && !isInside(layout, key, overlay.focus);
      const dim = item.id !== undefined && isDimmed(snapshot, item.id, viewRoot);
      const label = this.labelByKey.get(key);
      const alpha = (outside ? 0.15 : 1) * (dim ? 0.4 : 1) * (overlay.drag?.key === key ? 0.85 : 1);
      const dx = overlay.drag?.key === key ? overlay.drag.dx : 0;
      const dy = overlay.drag?.key === key ? overlay.drag.dy : 0;
      for (const layer of label ? [c, label] : [c]) {
        layer.alpha = alpha;
        layer.position.set(dx, dy);
      }
    }
    if (contentChanged) this.touchContent();
    if (overlay.drag) {
      // Keep the dragged card, with its words, above the others.
      const dragged = this.byKey.get(overlay.drag.key);
      const label = this.labelByKey.get(overlay.drag.key);
      if (dragged && dragged.parent !== this.dragLayer) this.dragLayer.addChild(dragged);
      if (label && label.parent !== this.dragLayer) this.dragLayer.addChild(label);
    } else if (wasDragging && this.dragLayer.children.length > 0) {
      // Dropped: put everything back in place by drawing the model again.
      this.render(model);
      return;
    }
    this.drawEdges();

    const g = this.overlay;
    g.clear();
    const ring = (key: string | undefined, color: number, soft: number, dashed = false) => {
      const item = key ? layout.byKey.get(key) : undefined;
      if (!item) return;
      const drag = overlay.drag?.key === key ? overlay.drag : undefined;
      const dx = drag?.dx ?? 0;
      const dy = drag?.dy ?? 0;
      const r = this.radius(item);
      g.roundRect(item.x - 4 + dx, item.y - 4 + dy, item.w + 8, item.h + 8, r + 4).stroke({
        width: 6,
        color: soft,
      });
      if (dashed) this.dashedRect(g, item.x + dx, item.y + dy, item.w, item.h, r, color, 2);
      else g.roundRect(item.x + dx, item.y + dy, item.w, item.h, r).stroke({ width: 2, color });
    };
    if (overlay.hover && overlay.hover !== overlay.selected) {
      const item = layout.byKey.get(overlay.hover);
      if (item && (item.kind === 'node' || item.kind === 'done')) {
        g.roundRect(item.x, item.y, item.w, item.h, this.radius(item)).stroke({
          width: 1.5,
          color: this.palette.control,
        });
      }
    }
    if (overlay.drop) {
      const p = this.palette;
      ring(
        overlay.drop.key,
        overlay.drop.ok ? p.accent : p.signal,
        overlay.drop.ok ? p.accentSoft : p.signalSoft,
        !overlay.drop.ok,
      );
    }
    ring(overlay.selected, this.palette.accent, this.palette.accentSoft);
    this.requestRender();
  }

  private radius(item: MapItem): number {
    if (item.kind === 'goal') return 14;
    const node = item.id ? this.model?.snapshot.byId[item.id] : undefined;
    return node?.type === 'repeat' ? item.h / 2 : 10;
  }

  private drawEdges(): void {
    const model = this.model;
    if (!model) return;
    const g = this.edges;
    g.clear();
    const { layout } = model;
    const focus = this.current.focus;
    const drag = this.current.drag;
    for (const edge of layout.edges) {
      const outside = focus !== undefined && !isInside(layout, edge.to, focus);
      const shift = drag && edge.to === drag.key ? drag : undefined;
      const e = shift ? { ...edge, x2: edge.x2 + shift.dx, y2: edge.y2 + shift.dy } : edge;
      g.moveTo(e.x1, e.y1);
      g.bezierCurveTo(...curve(e));
      g.stroke({ width: 1.5, color: this.palette.control2, alpha: outside ? 0.2 : 1 });
    }
  }

  private text(content: string, size: number, color: number, weight = '500', family = FONT): Text {
    return new Text({
      text: content,
      style: new TextStyle({
        fontFamily: family,
        fontSize: size,
        fontWeight: weight as '500',
        fill: color,
      }),
      resolution: RES,
    });
  }

  /** Cut a title with "…" to fit `max` pixels. */
  private fit(content: string, size: number, weight: string, max: number): string {
    const key = `${size}|${weight}|${max}|${content}`;
    const cached = this.fits.get(key);
    if (cached !== undefined) return cached;
    const style = new TextStyle({ fontFamily: FONT, fontSize: size, fontWeight: weight as '500' });
    const width = (s: string) => CanvasTextMetrics.measureText(s, style).width;
    let out = content;
    if (width(content) > max) {
      let lo = 0;
      let hi = content.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (width(`${content.slice(0, mid)}…`) <= max) lo = mid;
        else hi = mid - 1;
      }
      out = `${content.slice(0, lo).trimEnd()}…`;
    }
    this.fits.set(key, out);
    return out;
  }

  private dashedRect(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: number,
    width = 1.5,
  ): void {
    for (const [[ax, ay], [bx, by]] of dashes(roundedRectPoints(x, y, w, h, r), 5, 4)) {
      g.moveTo(ax, ay).lineTo(bx, by);
    }
    g.stroke({ width, color });
  }

  private icon(
    path: string,
    x: number,
    y: number,
    color: number,
    filled: boolean,
    size = 14,
  ): Graphics {
    const svg = filled
      ? `<svg viewBox="0 0 24 24"><path d="${path}" fill="#000"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="${path}" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    const g = new Graphics().svg(svg);
    g.tint = color;
    g.scale.set(size / 24);
    g.position.set(x, y - size / 2);
    return g;
  }

  private drawItem(item: MapItem, model: SceneModel): { shape: Container; label: Container } {
    const p = this.palette;
    const c = new Container();
    /** Words go to their own layer, hidden when the map is zoomed far out. */
    const l = new Container();
    const g = new Graphics();
    c.addChild(g);
    const { x, y, w, h } = item;
    const cy = y + h / 2;

    if (item.kind === 'goal') {
      const node = model.snapshot.byId[item.id as Id] as Node;
      g.roundRect(x, y, w, h, 14).fill(p.ink);
      const title = this.text(
        this.fit(node.title, 15, '700', w - 32),
        15,
        p.surface,
        '700',
        HEADING,
      );
      title.position.set(x + 16, y + 14);
      l.addChild(title);
      const badge = model.badge;
      if (badge.kind === 'counter') {
        const barW = w - 32 - 72;
        g.roundRect(x + 16, y + 50, barW, 4, 2).fill({ color: p.surface, alpha: 0.2 });
        g.roundRect(x + 16, y + 50, Math.max(4, barW * badge.ratio), 4, 2).fill(p.goalBar);
        const count = this.text(badge.text, 12, p.surface, '600');
        count.anchor.set(1, 0.5);
        count.position.set(x + w - 16, y + 52);
        l.addChild(count);
      } else if (badge.kind === 'closed') {
        const status = this.text(this.fit(badge.text, 12, '500', w - 32), 12, p.goalBar, '500');
        status.position.set(x + 16, y + 44);
        l.addChild(status);
      }
      return { shape: c, label: l };
    }

    if (item.kind === 'done') {
      g.roundRect(x, y, w, h, 10).fill(p.doneSoft);
      g.circle(x + 18, cy, 8).fill(p.done);
      g.moveTo(x + 14, cy)
        .lineTo(x + 17, cy + 3)
        .lineTo(x + 22, cy - 3)
        .stroke({ width: 2, color: p.onAccent });
      const label = this.text(strings.map.done(item.ids?.length ?? 0), 14, p.done, '600');
      label.anchor.set(0, 0.5);
      label.position.set(x + 34, cy);
      const chevron = this.text(item.open ? '‹' : '›', 16, p.done, '600');
      chevron.anchor.set(1, 0.5);
      chevron.position.set(x + w - 14, cy);
      l.addChild(label, chevron);
      return { shape: c, label: l };
    }

    if (item.kind === 'add' || item.kind === 'input') {
      this.dashedRect(g, x, y, w, h, 10, p.control2);
      if (item.kind === 'add') {
        const label = this.text(strings.map.addStep, 13, p.accent, '600');
        label.anchor.set(0, 0.5);
        label.position.set(x + 14, cy);
        const key = this.text(strings.map.addKey, 11, p.ink2, '600');
        key.anchor.set(1, 0.5);
        key.position.set(x + w - 14, cy);
        const kw = key.width + 12;
        g.roundRect(x + w - 8 - kw, cy - 10, kw, 20, 5).stroke({ width: 1, color: p.control2 });
        l.addChild(label, key);
      }
      return { shape: c, label: l };
    }

    // A node of the tree.
    const node = model.snapshot.byId[item.id as Id] as Node;
    const status = node.type === 'link' ? 'active' : node.status;
    const habit = node.type === 'repeat';
    const r = habit ? h / 2 : 10;
    let titleColor = p.ink;
    if (status === 'failed') {
      g.roundRect(x, y, w, h, r).fill(p.signalSoft).stroke({ width: 1, color: p.signalSoft });
      titleColor = p.signal;
    } else if (status === 'dropped') {
      this.dashedRect(g, x, y, w, h, r, p.control2);
      titleColor = p.ink2;
    } else if (habit) {
      g.roundRect(x, y, w, h, r).fill(p.surface);
      this.dashedRect(g, x, y, w, h, r, p.control);
    } else {
      g.roundRect(x, y, w, h, r).fill(p.surface).stroke({ width: 1, color: p.line });
    }

    // Icon by type and state (README §3).
    const ix = x + 18;
    if (status === 'failed') {
      g.circle(ix, cy, 8).fill(p.signal);
      g.moveTo(ix - 3, cy - 3)
        .lineTo(ix + 3, cy + 3)
        .moveTo(ix + 3, cy - 3)
        .lineTo(ix - 3, cy + 3)
        .stroke({ width: 1.6, color: p.signalSoft });
    } else if (status === 'dropped') {
      this.dashedCircle(g, ix, cy, 7.5, p.control);
    } else if (status === 'done') {
      g.circle(ix, cy, 8).fill(p.done);
      g.moveTo(ix - 4, cy)
        .lineTo(ix - 1, cy + 3)
        .lineTo(ix + 4, cy - 3)
        .stroke({ width: 2, color: p.onAccent });
    } else if (node.type === 'leading') {
      c.addChild(this.icon(STAR, ix - 7, cy, p.accent, true));
    } else if (habit) {
      c.addChild(this.icon(REPEAT, ix - 7, cy, p.accent, false));
    } else if (node.type === 'task') {
      g.circle(ix, cy, 7.5).stroke({ width: 1.8, color: p.control });
    }

    const weight = node.type === 'leading' && status === 'active' ? `+${node.weight ?? 1}` : '';
    const right = weight ? 34 : 12;
    const bold = node.type === 'leading' || node.type === 'note' ? '600' : '500';
    // An open folder has no icon; a closed one shows its status icon before the title.
    const left = node.type === 'note' && status === 'active' ? 14 : 34;
    const title = this.text(this.fit(node.title, 14, bold, w - left - right), 14, titleColor, bold);
    title.anchor.set(0, 0.5);
    title.position.set(x + left, cy);
    l.addChild(title);
    if (weight) {
      const plus = this.text(weight, 12, p.accent, '600');
      plus.anchor.set(1, 0.5);
      plus.position.set(x + w - 14, cy);
      l.addChild(plus);
    }

    const caption = model.captions.get(item.key);
    if (item.caption && caption) {
      const t = this.text(caption, 11, p.ink2, '500');
      t.position.set(x, y + h + 3);
      l.addChild(t);
    }

    if (model.next === node.id) {
      const label = this.text(strings.map.next, 11, p.accent, '600');
      const lw = label.width + 16;
      const top = y - (item.orbit ? 30 : 0) - 20;
      g.roundRect(x, top, lw, 18, 9).fill(p.accentSoft);
      label.position.set(x + 8, top + 2);
      l.addChild(label);
    }

    const days = model.orbits.get(item.key);
    if (item.orbit && days) {
      const dots = orbitDots(item, days.length);
      days.forEach((day, i) => {
        const d = dots[i] as { x: number; y: number };
        g.circle(d.x, d.y, DOT.r).fill(day.lit ? p.accent : p.line);
      });
    }
    return { shape: c, label: l };
  }

  private dashedCircle(g: Graphics, cx: number, cy: number, r: number, color: number): void {
    const steps = 12;
    for (let i = 0; i < steps; i += 1) {
      if (i % 2) continue;
      const a0 = (i / steps) * Math.PI * 2;
      const a1 = ((i + 1) / steps) * Math.PI * 2;
      g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      g.arc(cx, cy, r, a0, a1);
    }
    g.stroke({ width: 1.8, color });
  }
}
