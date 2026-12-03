/**
 * Drawing the map with PixiJS (docs/design/v2 §5 «Карта», v3 visual language). Imperative and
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
import type { Id, Node, Snapshot } from '../../core/model';
import { strings } from '../strings';
import type { Camera } from './camera';
import { dashes, roundedRectPoints } from './dash';
import type { DayMark } from '../days/days';
import type { GoalBadge } from '../goal/badge';
import { faceOf, glyphOf, metaOf, type Glyph } from '../goal/look';
import { curve, isInside, type MapItem, type MapLayout } from './layout';
import { backingSize, labelResolution, snapWorld } from './pixels';
import type { MapTheme, Metrics, Palette } from './theme';

extensions.add(CullerPlugin);

export interface SceneModel {
  layout: MapLayout;
  snapshot: Snapshot;
  /** Day view: the nodes marked on the day shown (empty when day view is off). */
  day: ReadonlyMap<Id, DayMark>;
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

/** Largest cached map picture: sides within the GPU limit, area within 8 Mpx (32 MB). */
const CACHE_MAX_SIDE = 8192;
const CACHE_MAX_AREA = 8_000_000;
/** Below this zoom the words are not drawn: they would be smaller than 6px. */
export const LABEL_MIN_SCALE = 0.45;
/** The goal's title may take two lines under a counter, three when it stands alone. */
const ROOT_LINES = 2;
const ROOT_LINES_ALONE = 3;

export class MapScene {
  readonly app: Application;
  private readonly world = new Container();
  /** Edges, cards and words: cached as one texture while it fits (fast pans on weak GPUs). */
  private readonly content = new Container();
  private cachedScale = 0;
  private recacheTimer = 0;
  private contentState = '';
  private camScale = 1;
  private cam: Camera = { x: 0, y: 0, scale: 1 };
  /**
   * Top left of the cached picture in map units (Pixi floors its bounds), while
   * it is cached; the world is placed so that this point is on a device pixel.
   */
  private cacheOrigin?: { x: number; y: number };
  /** Texture pixels per map pixel of every word (see `labelResolution`). */
  private labelRes = labelResolution(1, globalThis.devicePixelRatio || 1);
  private readonly edges = new Graphics();
  /** The wash of the selected branch, under the words (outside the cached picture). */
  private readonly under = new Graphics();
  private readonly nodes = new Container();
  private readonly labels = new Container();
  /** The card being dragged, above every other card and word. */
  private readonly dragLayer = new Container();
  private readonly byKey = new Map<string, Container>();
  private readonly labelByKey = new Map<string, Container>();
  private frame = 0;
  private readonly fits = new Map<string, string>();
  private model?: SceneModel;
  private current: Overlay = {};
  /** The canvas box as last observed: CSS pixels, and device pixels where the browser says. */
  private box: { w: number; h: number; dw?: number; dh?: number } = { w: 0, h: 0 };
  private observer?: ResizeObserver;
  /** Matches while the device pixel ratio stays what the renderer was sized for. */
  private dprQuery?: MediaQueryList;

  private readonly palette: Palette;
  private readonly m: Metrics;

  private constructor(
    app: Application,
    private readonly theme: MapTheme,
  ) {
    this.palette = theme.palette;
    this.m = theme.metrics;
    this.app = app;
    this.content.addChild(this.edges, this.nodes, this.labels);
    this.world.addChild(this.under, this.content, this.dragLayer);
    app.stage.addChild(this.world);
    // Draw only when something changes: the map is still most of the time.
    app.ticker.stop();
  }

  static async create(host: HTMLElement, theme: MapTheme): Promise<MapScene> {
    const app = new Application();
    const box = host.getBoundingClientRect();
    await app.init({
      width: Math.max(1, box.width),
      height: Math.max(1, box.height),
      // Transparent: the dotted grid of the page shows through.
      backgroundAlpha: 0,
      antialias: true,
      // The canvas fills the host in CSS; its backing store follows its device-pixel box.
      autoDensity: false,
      resolution: globalThis.devicePixelRatio || 1,
    });
    app.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(app.canvas);
    const scene = new MapScene(app, theme);
    scene.box = { w: box.width, h: box.height };
    scene.watchSize();
    return scene;
  }

  /**
   * Keep the backing store at exactly the device pixels the canvas is shown
   * on (a canvas off by a fraction of a pixel is resampled by the browser,
   * all of it blurred) and follow the device pixel ratio when it changes:
   * browser zoom, or the window moved to another screen.
   */
  private watchSize(): void {
    const canvas = this.app.canvas;
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const css = entry.contentBoxSize?.[0];
        const device = entry.devicePixelContentBoxSize?.[0];
        this.box = {
          w: css?.inlineSize ?? entry.contentRect.width,
          h: css?.blockSize ?? entry.contentRect.height,
          dw: device?.inlineSize,
          dh: device?.blockSize,
        };
        this.syncSize();
      });
      try {
        this.observer.observe(canvas, { box: 'device-pixel-content-box' });
      } catch {
        // Not supported (Safari): the CSS box times the ratio.
        this.observer.observe(canvas);
      }
    }
    this.watchDpr();
  }

  private watchDpr(): void {
    this.dprQuery?.removeEventListener('change', this.onDprChange);
    if (typeof matchMedia === 'undefined') return;
    this.dprQuery = matchMedia(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    this.dprQuery.addEventListener('change', this.onDprChange);
  }

  private readonly onDprChange = (): void => {
    this.watchDpr();
    this.syncSize();
  };

  /** Resize the backing store when the box or the ratio changed; draw at once (no blank frame). */
  private syncSize(): void {
    const dpr = globalThis.devicePixelRatio || 1;
    const { w, h, dw, dh } = this.box;
    if (!(w > 0 && h > 0)) return;
    const pw = backingSize(w, dpr, dw);
    const ph = backingSize(h, dpr, dh);
    const renderer = this.app.renderer;
    const canvas = this.app.canvas;
    const ratioChanged = renderer.resolution !== dpr;
    if (!ratioChanged && canvas.width === pw && canvas.height === ph) return;
    renderer.resize(pw / dpr, ph / dpr, dpr);
    // A new ratio: the cached picture and the words are drawn again for it.
    if (ratioChanged) this.touchContent();
    this.place();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.app.render();
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.recacheTimer);
    this.observer?.disconnect();
    this.dprQuery?.removeEventListener('change', this.onDprChange);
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

  /** After the host changed size (the canvas observes itself too; this measures it now). */
  resize(): void {
    const r = this.app.canvas.getBoundingClientRect();
    if (r.width !== this.box.w || r.height !== this.box.h) this.box = { w: r.width, h: r.height };
    this.syncSize();
  }

  setCamera(cam: Camera): void {
    this.cam = cam;
    this.world.scale.set(cam.scale);
    this.camScale = cam.scale;
    this.place();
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

  /**
   * Move the world to the camera, always on whole device pixels (under half a
   * pixel away). While the content is a cached picture, its top left goes to
   * a whole device pixel, so it is shown texel for pixel instead of being
   * smoothed. Drawn live, the world's own origin does: a pan then moves every
   * card and word by whole pixels, so the words (`roundPixels`) never jump
   * against their cards.
   */
  private place(): void {
    const origin = this.cacheOrigin ?? { x: 0, y: 0 };
    const { x, y } = snapWorld(this.cam, origin, this.app.renderer.resolution);
    this.world.position.set(x, y);
  }

  /** Draw the content live from now on (the cached picture is dropped). */
  private uncache(): void {
    this.content.cacheAsTexture(false);
    this.cachedScale = 0;
    this.cacheOrigin = undefined;
    this.place();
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
    this.uncache();
    this.sharpenLabels(dpr);
    // The cached picture must hold everything; culling is only for live drawing.
    this.setCulling(!fits);
    if (fits) {
      this.content.cacheAsTexture({ resolution: res, antialias: true });
      this.cachedScale = this.camScale;
      // The same bounds Pixi takes for the picture (it floors them to whole map units).
      const b = this.content.getLocalBounds();
      this.cacheOrigin = { x: Math.floor(b.minX), y: Math.floor(b.minY) };
      this.place();
    }
    this.requestRender();
  }

  /**
   * Rasterise the words again at the zoom that has settled, one texture pixel
   * per screen pixel (Pixi has no mipmaps for them). Hidden words keep theirs.
   */
  private sharpenLabels(dpr: number): void {
    if (!this.labels.visible) return;
    const res = labelResolution(this.camScale, dpr);
    if (Math.abs(Math.log(res / this.labelRes)) < 0.01) return;
    this.labelRes = res;
    const walk = (c: Container) => {
      for (const child of c.children) {
        if (child instanceof Text) child.resolution = res;
        else walk(child);
      }
    };
    walk(this.labels);
    walk(this.dragLayer);
  }

  /**
   * The content changed: draw it live and take a fresh picture once it settles
   * (new words get their textures on the first live frame).
   */
  private touchContent(): void {
    if (this.cachedScale) {
      this.uncache();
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
      this.uncache();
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
    this.drawSelection(overlay);
    this.requestRender();
  }

  /**
   * Under the nodes: the selected branch on a wash with a thin accent frame
   * (no ring), the hovered one with a hairline, a drop target in the accent or
   * in sienna when the move is refused.
   */
  private drawSelection(overlay: Overlay): void {
    const model = this.model;
    if (!model) return;
    const { layout } = model;
    const p = this.palette;
    const m = this.m;
    const g = this.under;
    g.clear();
    const box = (key: string | undefined, fill: number | null, line: number, width: number) => {
      const item = key ? layout.byKey.get(key) : undefined;
      if (!item || (item.kind !== 'node' && item.kind !== 'goal')) return;
      const drag = overlay.drag?.key === key ? overlay.drag : undefined;
      const pad = m.selectPad;
      const top = 0;
      const shape = g.roundRect(
        item.x - pad + (drag?.dx ?? 0),
        item.y - pad - top + (drag?.dy ?? 0),
        item.w + 2 * pad,
        item.h + 2 * pad + top,
        m.selectRadius,
      );
      if (fill !== null) shape.fill(fill);
      shape.stroke({ width, color: line });
    };
    if (overlay.hover && overlay.hover !== overlay.selected) {
      box(overlay.hover, null, p.pillLine, m.hairline);
    }
    if (overlay.drop) {
      box(
        overlay.drop.key,
        overlay.drop.ok ? p.accentWash : p.signalSoft,
        overlay.drop.ok ? p.accent : p.signal,
        m.hairline,
      );
    }
    box(overlay.selected, p.accentWash, p.accentBorder, m.hairline);
  }

  /** Keys from the root down to `key`: the way to the selected branch. */
  private pathTo(layout: MapLayout, key: string | undefined): Set<string> {
    const path = new Set<string>();
    let current = key;
    while (current !== undefined) {
      path.add(current);
      current = layout.byKey.get(current)?.parent;
    }
    return path;
  }

  private drawEdges(): void {
    const model = this.model;
    if (!model) return;
    const g = this.edges;
    g.clear();
    const { layout, snapshot } = model;
    const focus = this.current.focus;
    const drag = this.current.drag;
    const p = this.palette;
    const way = this.pathTo(layout, this.current.selected);
    for (const edge of layout.edges) {
      const outside = focus !== undefined && !isInside(layout, edge.to, focus);
      const shift = drag && edge.to === drag.key ? drag : undefined;
      const e = shift ? { ...edge, x2: edge.x2 + shift.dx, y2: edge.y2 + shift.dy } : edge;
      // Thin neutral curves; the way to the selected branch in the accent, to a failure in sienna.
      const to = layout.byKey.get(edge.to);
      const node = to?.id ? snapshot.byId[to.id] : undefined;
      const failed = !!node && node.type !== 'link' && node.status === 'failed';
      const onWay = way.has(edge.to) && way.has(edge.from);
      const color = onWay ? p.accent : failed ? p.curveFailed : p.curve;
      g.moveTo(e.x1, e.y1);
      g.bezierCurveTo(...curve(e));
      g.stroke({
        width: onWay ? this.m.edgePath : this.m.edge,
        color,
        alpha: outside ? this.m.outsideAlpha : 1,
      });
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
      resolution: this.labelRes,
      // At one texture pixel per screen pixel a word must also sit on whole pixels
      // (of the cached picture, or of the screen when drawn live), or it is smeared.
      roundPixels: true,
    });
  }

  private style(size: number, weight: number | string, family: string, spacing = 0): TextStyle {
    return new TextStyle({
      fontFamily: family,
      fontSize: size,
      fontWeight: String(weight) as '500',
      letterSpacing: spacing,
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
    const style = this.style(size, weight, family, spacing);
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
    const style = this.style(size, weight, family);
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
    width = this.m.hairline,
  ): void {
    for (const [[ax, ay], [bx, by]] of dashes(roundedRectPoints(x, y, w, h, r), 4, 4)) {
      g.moveTo(ax, ay).lineTo(bx, by);
    }
    g.stroke({ width, color });
  }

  /**
   * The glyph of a node (README v3, 1): the shape is the type, the state the
   * colour. Drawn in a `size` box centred on (cx, cy); paths follow the 20px
   * box of the mockups.
   */
  private glyph(g: Graphics, glyph: Glyph, cx: number, cy: number): void {
    const p = this.palette;
    const k = this.m.glyph / 20;
    const line = this.m.glyphLine;
    const { shape, state } = glyph;
    let fill = p.paper;
    let stroke = p.ink;
    if (state === 'marked') fill = stroke = p.accent;
    if (state === 'failed') {
      fill = p.signalSoft;
      stroke = p.signal;
    }

    if (shape === 'circle') g.circle(cx, cy, 8 * k);
    else {
      const r = 8.2 * k;
      g.poly([cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy]);
    }
    g.fill(fill).stroke({ width: line, color: stroke, join: 'round' });

    const at = (x: number, y: number): [number, number] => [cx + (x - 10) * k, cy + (y - 10) * k];
    if (state === 'failed') {
      g.moveTo(...at(6.8, 10))
        .lineTo(...at(13.2, 10))
        .stroke({ width: line, color: p.signal, cap: 'round' });
    }
  }

  private drawItem(item: MapItem, model: SceneModel): { shape: Container; label: Container } {
    const p = this.palette;
    const m = this.m;
    const fonts = this.theme.fonts;
    const c = new Container();
    /** Words go to their own layer, hidden when the map is zoomed far out. */
    const l = new Container();
    const g = new Graphics();
    c.addChild(g);
    const { x, y, w, h } = item;
    const cy = y + h / 2;

    if (item.kind === 'goal') {
      // The root: no card. A big counter in Literata when the goal counts, the title under it.
      const node = model.snapshot.byId[item.id as Id] as Node;
      const badge = model.badge;
      const parts: Container[] = [];
      if (badge.kind === 'counter') {
        const row = new Container();
        const count = this.text(String(badge.points), m.fsCounter, p.ink, m.fwRoot, fonts.count);
        count.style.letterSpacing = m.trackingCounter * m.fsCounter;
        const of = this.text(
          strings.badge.ofTarget(badge.target),
          m.fsSmall,
          p.ink2,
          m.fwRegular,
          fonts.mono,
        );
        of.position.set(count.width + m.glyphGap / 2, count.height - of.height - m.fsSmall / 3);
        row.addChild(count, of);
        parts.push(row);
      }
      const big = badge.kind !== 'counter';
      const size = big ? m.fsTitle : m.fsRoot;
      const day = model.day.get(node.id);
      const title = this.text(
        this.wrap(node.title, size, m.fwRoot, w, fonts.count, big ? ROOT_LINES_ALONE : ROOT_LINES),
        size,
        day ? p.accent : p.ink,
        m.fwRoot,
        fonts.count,
      );
      title.style.lineHeight = size * m.lhTitle;
      parts.push(title);
      const lines: { text: string; colour: number }[] = [];
      if (badge.kind === 'closed') {
        const colour =
          badge.status === 'failed' ? p.signalInk : badge.status === 'done' ? p.accent : p.ink2;
        lines.push({ text: badge.text, colour });
      }
      const meta = day ? metaOf(model.snapshot, node.id, day) : undefined;
      if (meta) lines.push({ text: meta.text, colour: p.accent });
      for (const line of lines) {
        parts.push(
          this.text(
            this.fit(line.text, m.fsMeta, m.fwItem, w, fonts.mono),
            m.fsMeta,
            line.colour,
            m.fwItem,
            fonts.mono,
          ),
        );
      }
      const gap = m.glyphGap / 2;
      const total = parts.reduce((sum, part, i) => sum + part.height + (i > 0 ? gap : 0), 0);
      let top = cy - total / 2;
      for (const part of parts) {
        part.position.set(x, top);
        l.addChild(part);
        top += part.height + gap;
      }
      return { shape: c, label: l };
    }

    if (item.kind === 'add' || item.kind === 'input') {
      // The one dashed thing of the map.
      this.dashedRect(g, x, y, w, h, m.selectRadius, p.dashed);
      if (item.kind === 'add') {
        const label = this.text(strings.map.addStep, m.fsStep, p.accent, m.fwItem, fonts.text);
        label.anchor.set(0, 0.5);
        label.position.set(x + m.glyphGap, cy);
        const key = this.text(strings.map.addKey, m.fsMeta, p.ink3, m.fwRegular, fonts.mono);
        key.anchor.set(1, 0.5);
        key.position.set(x + w - m.glyphGap, cy);
        l.addChild(label, key);
      }
      return { shape: c, label: l };
    }

    // A node of the tree: glyph, title and a mono line, on paper.
    const node = model.snapshot.byId[item.id as Id] as Node;
    const day = model.day.get(node.id);
    const look = glyphOf(node, day);
    const face = faceOf(node);
    const meta = metaOf(model.snapshot, node.id, day);

    const left = m.glyph + m.glyphGap;
    const max = w - left;
    const size = face === 'count' ? m.fsResult : m.fsStep;
    const weight = face === 'count' ? m.fwResult : m.fwStep;
    const family = face === 'count' ? fonts.count : fonts.text;
    // A day with only «Не вышло» is not a marked day: the title stays ink, as in the list.
    const colour = day && !day.missed ? p.accent : p.ink;

    const title = this.text(
      this.fit(node.title, size, weight, max, family),
      size,
      colour,
      weight,
      family,
    );
    const titleH = size * m.lhSnug;
    const metaH = meta ? m.metaGap + m.fsMeta * m.lhSnug : 0;
    const top = cy - (titleH + metaH) / 2;
    title.anchor.set(0, 0.5);
    title.position.set(x + left, top + titleH / 2);
    l.addChild(title);
    this.glyph(g, look, x + m.glyph / 2, top + titleH / 2);

    if (meta) {
      const signal = meta.tone === 'signal';
      const accent = meta.tone === 'accent';
      const indent = signal ? m.reasonPad : 0;
      const metaColour = signal ? p.signalInk : accent ? p.accent : p.ink2;
      const metaWeight = accent ? m.fwItem : m.fwRegular;
      const line = this.text(
        this.fit(meta.text, m.fsMeta, metaWeight, max - indent, fonts.mono),
        m.fsMeta,
        metaColour,
        metaWeight,
        fonts.mono,
      );
      const metaTop = top + titleH + m.metaGap;
      line.position.set(x + left + indent, metaTop);
      l.addChild(line);
      if (signal) {
        // The reason of a failure: a thin sienna line on its left.
        g.moveTo(x + left, metaTop)
          .lineTo(x + left, metaTop + m.fsMeta * m.lhSnug)
          .stroke({ width: m.lineStrong, color: p.signal });
      }
    }
    return { shape: c, label: l };
  }
}
