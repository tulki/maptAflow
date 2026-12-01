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
import type { MapTheme, Metrics, Palette } from './theme';

extensions.add(CullerPlugin);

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

const RES = Math.min(4, (globalThis.devicePixelRatio || 1) * 2);
/** Largest cached map picture: sides within the GPU limit, area within 8 Mpx (32 MB). */
const CACHE_MAX_SIDE = 8192;
const CACHE_MAX_AREA = 8_000_000;
/** Below this zoom the words are not drawn: they would be smaller than 6px. */
export const LABEL_MIN_SCALE = 0.45;
/** The goal's title may take two lines on its card. */
const GOAL_LINES = 2;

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

  private readonly palette: Palette;
  private readonly m: Metrics;
  /** The root the muted colours were drawn for (see `isDimmed`). */
  private drawnRoot: string | undefined;

  private constructor(
    app: Application,
    private readonly theme: MapTheme,
  ) {
    this.palette = theme.palette;
    this.m = theme.metrics;
    this.app = app;
    this.content.addChild(this.edges, this.nodes, this.labels);
    this.world.addChild(this.content, this.dragLayer, this.overlay);
    app.stage.addChild(this.world);
    // Draw only when something changes: the map is still most of the time.
    app.ticker.stop();
  }

  static async create(host: HTMLElement, theme: MapTheme): Promise<MapScene> {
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
    return new MapScene(app, theme);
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
    this.recacheTimer = window.setTimeout(() => this.recache(), this.m.recacheMs);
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
    this.drawnRoot = this.viewRoot(model, this.current);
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

  /** The root of the view: the branch entered, or the goal (the first item). */
  private viewRoot(model: SceneModel, overlay: Overlay): string | undefined {
    const { layout } = model;
    return layout.byKey.get(overlay.focus ?? '')?.id ?? layout.items[0]?.id;
  }

  setOverlay(overlay: Overlay): void {
    const wasDragging = this.current.drag !== undefined;
    this.current = overlay;
    const model = this.model;
    if (!model) return;
    // Muted colours depend on the root of the view: entering a branch redraws the cards.
    if (!overlay.drag && !wasDragging && this.viewRoot(model, overlay) !== this.drawnRoot) {
      this.render(model);
      return;
    }
    // Dragging moves a card every frame: draw live, cache again on drop.
    if (overlay.drag && this.cachedScale) {
      this.content.cacheAsTexture(false);
      this.cachedScale = 0;
      this.setCulling(true);
    } else if (!overlay.drag && wasDragging) this.scheduleRecache();
    const state = `${overlay.focus ?? ''}|${overlay.drag ? `${overlay.drag.key}:${overlay.drag.dx}:${overlay.drag.dy}` : ''}`;
    const contentChanged = state !== this.contentState;
    this.contentState = state;
    const { layout } = model;
    for (const [key, c] of this.byKey) {
      const outside = overlay.focus !== undefined && !isInside(layout, key, overlay.focus);
      const label = this.labelByKey.get(key);
      // Outside the branch entered the map fades; a status never does (it has its colour).
      const alpha =
        (outside ? this.m.outsideAlpha : 1) * (overlay.drag?.key === key ? this.m.dragAlpha : 1);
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
      const f = this.m.lineFocus;
      g.roundRect(
        item.x - 2 * f + dx,
        item.y - 2 * f + dy,
        item.w + 4 * f,
        item.h + 4 * f,
        r + 2 * f,
      ).stroke({ width: 3 * f, color: soft });
      if (dashed) this.dashedRect(g, item.x + dx, item.y + dy, item.w, item.h, r, color, f);
      else g.roundRect(item.x + dx, item.y + dy, item.w, item.h, r).stroke({ width: f, color });
    };
    if (overlay.hover && overlay.hover !== overlay.selected) {
      const item = layout.byKey.get(overlay.hover);
      if (item && (item.kind === 'node' || item.kind === 'done')) {
        g.roundRect(item.x, item.y, item.w, item.h, this.radius(item)).stroke({
          width: this.m.lineStrong,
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
    if (item.kind === 'goal') return this.m.goalRadius;
    const node = item.id ? this.model?.snapshot.byId[item.id] : undefined;
    if (node?.type === 'repeat') return item.h / 2;
    if (node?.type === 'leading') return this.m.resultRadius;
    return this.m.stepRadius;
  }

  private drawEdges(): void {
    const model = this.model;
    if (!model) return;
    const g = this.edges;
    g.clear();
    const { layout } = model;
    const focus = this.current.focus;
    const drag = this.current.drag;
    const p = this.palette;
    for (const edge of layout.edges) {
      const outside = focus !== undefined && !isInside(layout, edge.to, focus);
      const shift = drag && edge.to === drag.key ? drag : undefined;
      const e = shift ? { ...edge, x2: edge.x2 + shift.dx, y2: edge.y2 + shift.dy } : edge;
      // The line to a done item takes the colour of "done"; to a muted one, the muted line.
      const to = layout.byKey.get(edge.to);
      const node = to?.id ? model.snapshot.byId[to.id] : undefined;
      const done =
        to?.kind === 'done' || (!!node && node.type !== 'link' && node.status === 'done');
      const muted = to?.id !== undefined && isDimmed(model.snapshot, to.id, this.drawnRoot);
      const color = muted ? p.mutedLine : done ? p.edgeDone : p.edge;
      g.moveTo(e.x1, e.y1);
      g.bezierCurveTo(...curve(e));
      g.stroke({ width: this.m.edge, color, alpha: outside ? this.m.outsideAlpha : 1 });
    }
  }

  private text(
    content: string,
    size: number,
    color: number,
    weight: number | string = this.m.fwItem,
    family = this.theme.fonts.text,
  ): Text {
    return new Text({
      text: content,
      style: new TextStyle({
        fontFamily: family,
        fontSize: size,
        fontWeight: String(weight) as '500',
        fill: color,
      }),
      resolution: RES,
    });
  }

  /** Cut a title with "…" to fit `max` pixels. */
  private fit(
    content: string,
    size: number,
    weight: number | string,
    max: number,
    family = this.theme.fonts.text,
    spacing = 0,
  ): string {
    const key = `${size}|${weight}|${max}|${family}|${spacing}|${content}`;
    const cached = this.fits.get(key);
    if (cached !== undefined) return cached;
    const style = new TextStyle({
      fontFamily: family,
      fontSize: size,
      fontWeight: String(weight) as '500',
      letterSpacing: spacing,
    });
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

  /** Break a title into at most `lines` lines of `max` pixels; the last one ends in "…". */
  private wrap(
    content: string,
    size: number,
    weight: number | string,
    max: number,
    family: string,
    lines: number,
  ): string {
    const style = new TextStyle({
      fontFamily: family,
      fontSize: size,
      fontWeight: String(weight) as '500',
    });
    const width = (t: string) => CanvasTextMetrics.measureText(t, style).width;
    const out: string[] = [];
    let words = content.split(/\s+/).filter(Boolean);
    while (words.length > 0 && out.length < lines - 1) {
      let n = 1;
      while (n < words.length && width(words.slice(0, n + 1).join(' ')) <= max) n++;
      if (width(words.slice(0, n).join(' ')) > max) break;
      out.push(words.slice(0, n).join(' '));
      words = words.slice(n);
    }
    if (words.length > 0) out.push(this.fit(words.join(' '), size, weight, max, family));
    return out.join('\n');
  }

  private dashedRect(
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: number,
    width = this.m.lineStrong,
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
    size = this.m.icon,
  ): Graphics {
    // The colour goes into the SVG itself: a tint multiplies, and black stays black.
    const hex = `#${color.toString(16).padStart(6, '0')}`;
    const svg = filled
      ? `<svg viewBox="0 0 24 24"><path d="${path}" fill="${hex}"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="${path}" fill="none" stroke="${hex}" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    const g = new Graphics().svg(svg);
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

    const m = this.m;

    if (item.kind === 'goal') {
      // The goal: the biggest card, an accent frame and stripe, the title in the heading face.
      const node = model.snapshot.byId[item.id as Id] as Node;
      g.roundRect(x, y, w, h, m.goalRadius)
        .fill(p.surface)
        .stroke({ width: m.lineFocus, color: p.goalLine });
      const stripeX = x + m.padX;
      g.roundRect(stripeX, y + m.padX, m.goalStripe, h - 2 * m.padX, m.goalStripe / 2).fill(
        p.goalStripe,
      );
      const left = stripeX + m.goalStripe + m.padX;
      const inner = x + w - m.padX - left;
      const font = this.theme.fonts.heading;
      const title = this.text(
        this.wrap(node.title, m.fsGoal, m.fwGoal, inner, font, GOAL_LINES),
        m.fsGoal,
        p.ink,
        m.fwGoal,
        font,
      );
      title.style.lineHeight = m.fsGoal * m.lhTitle;
      title.position.set(left, y + m.padX);
      l.addChild(title);
      const badge = model.badge;
      const baseline = y + h - m.padX - m.fsCap / 2;
      if (badge.kind === 'counter') {
        const count = this.text(badge.text, m.fsCap, p.ink2, m.fwStrong);
        count.anchor.set(1, 0.5);
        count.position.set(x + w - m.padX, baseline);
        l.addChild(count);
        const barW = inner - count.width - m.padX;
        const barH = m.statusDot / 2;
        g.roundRect(left, baseline - barH / 2, barW, barH, barH / 2).fill(p.line);
        g.roundRect(
          left,
          baseline - barH / 2,
          Math.max(barH, barW * badge.ratio),
          barH,
          barH / 2,
        ).fill(p.accent);
      } else if (badge.kind === 'closed') {
        const colour =
          badge.status === 'done'
            ? p.statusDone
            : badge.status === 'failed'
              ? p.statusFailed
              : p.statusDropped;
        const status = this.text(
          this.fit(badge.text, m.fsCap, m.fwStrong, inner),
          m.fsCap,
          colour,
          m.fwStrong,
        );
        status.anchor.set(0, 0.5);
        status.position.set(left, baseline);
        l.addChild(status);
      }
      return { shape: c, label: l };
    }

    if (item.kind === 'done') {
      g.roundRect(x, y, w, h, m.stepRadius).fill(p.doneSoft);
      this.statusIcon(g, 'done', x + m.padX + m.statusDot, cy);
      const label = this.text(
        strings.map.done(item.ids?.length ?? 0),
        m.fsStep,
        p.done,
        m.fwStrong,
      );
      label.anchor.set(0, 0.5);
      label.position.set(x + 2 * m.padX + 2 * m.statusDot, cy);
      const chevron = this.text(item.open ? '‹' : '›', m.fsResult, p.done, m.fwStrong);
      chevron.anchor.set(1, 0.5);
      chevron.position.set(x + w - m.padX, cy);
      l.addChild(label, chevron);
      return { shape: c, label: l };
    }

    if (item.kind === 'add' || item.kind === 'input') {
      this.dashedRect(g, x, y, w, h, m.stepRadius, p.control2);
      if (item.kind === 'add') {
        const label = this.text(strings.map.addStep, m.fsStep, p.accent, m.fwStrong);
        label.anchor.set(0, 0.5);
        label.position.set(x + m.padX, cy);
        const key = this.text(strings.map.addKey, m.fsMeta, p.ink2, m.fwStrong);
        key.anchor.set(1, 0.5);
        key.position.set(x + w - m.padX, cy);
        const kw = key.width + m.padX;
        const kh = m.fsMeta + m.statusDot + m.hairline;
        g.roundRect(x + w - m.padX / 2 - kw, cy - kh / 2, kw, kh, m.radiusS).stroke({
          width: m.hairline,
          color: p.control2,
        });
        l.addChild(label, key);
      }
      return { shape: c, label: l };
    }

    // A node of the tree: its type gives the size and weight, its status the colour.
    const node = model.snapshot.byId[item.id as Id] as Node;
    const status = node.type === 'link' ? 'active' : node.status;
    const muted = isDimmed(model.snapshot, node.id, this.drawnRoot);
    const result = node.type === 'leading';
    const habit = node.type === 'repeat';
    const folder = node.type === 'note';
    const r = this.radius(item);

    let titleColor = p.ink;
    if (status === 'done') titleColor = p.statusDone;
    else if (status === 'failed') titleColor = p.statusFailed;
    else if (status === 'dropped') titleColor = p.statusDropped;
    if (muted) titleColor = p.mutedInk;

    // The card.
    if (folder) {
      // A folder has no box: a heading of its group, with a rule to its children.
    } else if (muted) {
      g.roundRect(x, y, w, h, r)
        .fill(p.mutedFill)
        .stroke({ width: m.hairline, color: p.mutedLine });
    } else if (status === 'failed') {
      g.roundRect(x, y, w, h, r).fill(p.statusFailedBg);
    } else if (status === 'dropped') {
      this.dashedRect(g, x, y, w, h, r, p.control2);
    } else if (result) {
      g.roundRect(x, y, w, h, r)
        .fill(p.surface)
        .stroke({ width: m.lineStrong, color: p.resultLine });
    } else {
      g.roundRect(x, y, w, h, r).fill(p.surface).stroke({ width: m.hairline, color: p.stepLine });
    }

    // The icon: type while open, status once closed (README §3).
    const ix = x + m.padX + m.statusDot / 2;
    const hasIcon = !folder || status !== 'active';
    if (status !== 'active') {
      this.statusIcon(g, status, ix, cy, muted);
    } else if (result) {
      c.addChild(this.icon(STAR, ix - m.icon / 2, cy, muted ? p.mutedInk : p.accent, true));
    } else if (habit) {
      c.addChild(this.icon(REPEAT, ix - m.icon / 2, cy, muted ? p.mutedInk : p.accent, false));
    } else if (!folder) {
      g.circle(ix, cy, m.statusDot - 0.5).stroke({
        width: m.lineStrong,
        color: muted ? p.mutedLine : p.control,
      });
    }

    const size = result ? m.fsResult : folder ? m.fsFolder : m.fsStep;
    const weight = result ? m.fwResult : folder ? m.fwFolder : m.fwStep;
    const weightText = result && status === 'active' ? `+${node.weight ?? 1}` : '';
    const left = hasIcon ? 2 * m.padX + m.statusDot : folder ? 0 : m.padX;
    let right = m.padX;

    if (weightText) {
      // The weight of a result: a small badge on the right.
      const plus = this.text(weightText, m.fsMeta, muted ? p.mutedInk : p.accent, m.fwStrong);
      plus.anchor.set(0.5, 0.5);
      const bw = plus.width + m.padX;
      const bh = m.fsMeta + m.statusDot;
      const bx = x + w - m.padX / 2 - bw;
      g.roundRect(bx, cy - bh / 2, bw, bh, bh / 2).fill(muted ? p.mutedLine : p.accentSoft);
      plus.position.set(bx + bw / 2, cy);
      l.addChild(plus);
      right = bw + m.padX;
    }

    const spacing = folder ? this.theme.trackingCap * size : 0;
    const shown = folder ? node.title.toLocaleUpperCase() : node.title;
    const titleText = this.fit(
      shown,
      size,
      weight,
      w - left - right,
      this.theme.fonts.text,
      spacing,
    );
    const title = this.text(
      titleText,
      size,
      folder && !muted && status === 'active' ? p.ink2 : titleColor,
      weight,
    );
    title.style.letterSpacing = spacing;
    title.anchor.set(0, 0.5);
    title.position.set(x + left, cy);
    l.addChild(title);

    if (folder) {
      // The rule after the heading carries the line on to the children.
      const from = x + left + title.width + m.padX / 2;
      if (from < x + w) {
        g.moveTo(from, cy)
          .lineTo(x + w, cy)
          .stroke({
            width: m.hairline,
            color: muted ? p.mutedLine : p.edge,
          });
      }
    }
    if (status === 'dropped') {
      // "Передумал": crossed out, as in the list.
      g.moveTo(x + left, cy)
        .lineTo(x + left + title.width, cy)
        .stroke({
          width: m.hairline,
          color: titleColor,
        });
    }

    const caption = model.captions.get(item.key);
    if (item.caption && caption) {
      const t = this.text(caption, m.fsMeta, p.ink2, m.fwItem);
      t.position.set(x, y + h + (m.caption - m.fsMeta) / 2);
      l.addChild(t);
    }

    if (model.next === node.id) {
      const label = this.text(strings.map.next, m.fsMeta, p.accent, m.fwStrong);
      const lh = m.fsMeta + m.statusDot - 1;
      const lw = label.width + 2 * m.statusDot;
      const top = y - (item.orbit ? m.orbit : 0) - m.label + 2;
      g.roundRect(x, top, lw, lh, lh / 2).fill(p.accentSoft);
      label.anchor.set(0, 0.5);
      label.position.set(x + m.statusDot, top + lh / 2);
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

  /** Check, cross or dashed circle of a closed item (status by colour and sign). */
  private statusIcon(
    g: Graphics,
    status: 'done' | 'failed' | 'dropped',
    cx: number,
    cy: number,
    muted = false,
  ): void {
    const p = this.palette;
    const d = this.m.statusDot;
    const k = d / 2;
    if (status === 'dropped') {
      this.dashedCircle(g, cx, cy, d - 0.5, muted ? p.mutedLine : p.control);
      return;
    }
    const fill = muted ? p.mutedInk : status === 'done' ? p.statusDone : p.statusFailed;
    g.circle(cx, cy, d).fill(fill);
    if (status === 'done') {
      g.moveTo(cx - k, cy)
        .lineTo(cx - k / 4, cy + k * 0.75)
        .lineTo(cx + k, cy - k * 0.75)
        .stroke({ width: this.m.lineFocus, color: p.onAccent });
    } else {
      const e = k * 0.75;
      g.moveTo(cx - e, cy - e)
        .lineTo(cx + e, cy + e)
        .moveTo(cx + e, cy - e)
        .lineTo(cx - e, cy + e)
        .stroke({ width: this.m.lineStrong, color: p.onAccent });
    }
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
    g.stroke({ width: this.m.lineStrong, color });
  }
}
