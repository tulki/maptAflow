import {
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  onCleanup,
  onMount,
  Show,
  untrack,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import type { Id, MaptaEvent } from '../../core/model';
import { canMove } from '../../core/rules';
import { nextStep } from '../../core/todo';
import { weekdayOf } from '../../core/time';
import { buzz, withUndo } from '../actions';
import { today, useApp } from '../context';
import { titleOf } from '../describe';
import { shortDate } from '../format';
import { added, indent, outdent, type AddState } from '../goal/inlineAdd';
import { goalBadge } from '../goal/badge';
import { canHoldSteps } from '../goal/tree';
import { strings } from '../strings';
import { pushToast } from '../toasts';
import {
  between,
  shows,
  opening,
  ensureVisible,
  fit,
  toScreen,
  toWorld,
  viewRect,
  ZOOM,
  zoomAt,
  type Camera,
} from './camera';
import { spaceAction, step, type Arrow } from './keys';
import { hitTest, isInside, layoutTree, type MapItem, type Rect } from './layout';
import { dotAt, orbitDots, orbitFor, photoIndex, towardIndex, type OrbitDay } from './orbit';
import { MapScene, type SceneModel } from './scene';
import { layoutSizes, readTheme } from './theme';

const DRAG_START = 6;
const DOUBLE_MS = 320;

interface Tip {
  left: number;
  top: number;
  day: OrbitDay;
}

/**
 * «Карта» (docs/design/v2 §5): the goal's tree on a canvas. Selection is the
 * same as in «Список» and the panel; every change goes through commands.
 */
export function MapView(props: {
  goalId: Id;
  selected: Id;
  onSelect: (id: Id) => void;
  /** Phone: a tap opens the item sheet. */
  onOpen?: (id: Id) => void;
  touch?: boolean;
  /** Where the breadcrumbs go (the bar above the map); inside the map when absent. */
  crumbsHost?: HTMLElement;
}) {
  const app = useApp();
  const date = today();
  let host!: HTMLDivElement;
  let mini!: HTMLCanvasElement;
  let corner: HTMLDivElement | undefined;
  let keysWrap: HTMLDivElement | undefined;
  let input: HTMLInputElement | undefined;
  let scene: MapScene | undefined;
  // Colours, sizes and durations of tokens.css (read once; the page's styles are loaded).
  const theme = readTheme();
  const palette = theme.palette;
  const metrics = theme.metrics;
  const sizes = layoutSizes(metrics);
  /** Height of the minimap with its gap: kept free even while it is hidden. */
  const minimapRoom = metrics.minimapH + metrics.space2;
  let cam: Camera = { x: 0, y: 0, scale: 1 };
  let frame = 0;

  const [ready, setReady] = createSignal(false);
  const [camTick, setCamTick] = createSignal(0);
  const [unfolded, setUnfolded] = createSignal<ReadonlySet<Id>>(new Set());
  const [adding, setAdding] = createSignal<AddState | null>(null);
  const [draft, setDraft] = createSignal('');
  // eslint-disable-next-line solid/reactivity -- the first focus is the goal; later set by zooming
  const [focus, setFocus] = createSignal<string>(props.goalId);
  const [hover, setHover] = createSignal<string>();
  const [tip, setTip] = createSignal<Tip>();
  const [drag, setDrag] = createSignal<{ key: string; dx: number; dy: number }>();
  const [drop, setDrop] = createSignal<{ key: string; ok: boolean }>();
  const [keysOpen, setKeysOpen] = createSignal(false);
  const [treeShown, setTreeShown] = createSignal(false);

  const next = createMemo(() => nextStep(app.store.snapshot(), props.goalId, date));
  const layout = createMemo(() => {
    const s = app.store.snapshot();
    const sel = s.byId[props.selected];
    const addUnder =
      !adding() && sel && sel.id !== props.goalId && canHoldSteps(sel) ? sel.id : undefined;
    return layoutTree(s, props.goalId, {
      unfolded: unfolded(),
      addUnder,
      inputUnder: adding()?.parent,
      next: next(),
      sizes,
    });
  });

  const model = createMemo<SceneModel>(() => {
    const s = app.store.snapshot();
    const l = layout();
    const indexes = { toward: towardIndex(s), photos: photoIndex(s) };
    const orbits = new Map<string, OrbitDay[]>();
    for (const item of l.items) {
      if (item.id && item.orbit) orbits.set(item.key, orbitFor(s, item.id, date, indexes));
    }
    return {
      layout: l,
      snapshot: s,
      today: date,
      next: next(),
      orbits,
      badge: goalBadge(s, props.goalId, app.store.progress(props.goalId)),
    };
  });

  // ------------------------------------------------------------------ camera

  const view = () => ({ w: host.clientWidth, h: host.clientHeight });

  function applyCamera(next: Camera) {
    cam = next;
    scene?.setCamera(next);
    // The dotted grid moves and scales with the map.
    const cell = metrics.grid * next.scale;
    host.style.backgroundSize = `${cell}px ${cell}px`;
    host.style.backgroundPosition = `${next.x}px ${next.y}px`;
    setCamTick(camTick() + 1);
    setTip(undefined);
    // The minimap is only worth its corner when part of the tree is off screen.
    setTreeShown(shows(next, padded(layout().bounds), host.clientWidth, host.clientHeight));
    drawMini();
  }

  function animateTo(target: Camera, ms = metrics.zoomMs) {
    cancelAnimationFrame(frame);
    const from = cam;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / ms;
      applyCamera(between(from, target, t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  const focusBox = (key: string): Rect => layout().subtree.get(key) ?? layout().bounds;
  /**
   * Height kept free at the bottom when fitting: the corner (minimap and zoom)
   * and the key hints sit there. The minimap counts even when hidden, so that
   * fitting never depends on whether it is shown.
   */
  const bottomReserve = (): number => {
    const top = host.getBoundingClientRect().top + host.clientHeight;
    let reserve = 0;
    for (const el of [corner, keysWrap]) {
      if (el) reserve = Math.max(reserve, top - el.getBoundingClientRect().top);
    }
    if (mini && mini.offsetHeight === 0 && !props.touch) reserve += minimapRoom;
    return reserve;
  };
  const fitTo = (key: string) => {
    const v = view();
    return fit(padded(focusBox(key)), v.w, v.h, props.touch ? 24 : 56, 1, bottomReserve());
  };
  /** Room above for orbits and labels of the top row. */
  const padded = (r: Rect): Rect => ({ x: r.x, y: r.y - 40, w: r.w, h: r.h + 40 });

  function zoomBy(factor: number) {
    const v = view();
    animateTo(zoomAt(cam, v.w / 2, v.h / 2, factor), metrics.zoomStepMs);
  }

  function enter(key: string) {
    const item = layout().byKey.get(key);
    if (!item || (layout().kids.get(key) ?? []).length === 0) return;
    setFocus(key);
    animateTo(fitTo(key));
  }

  function back(): boolean {
    const current = focus();
    if (current === props.goalId) return false;
    const parent = layout().byKey.get(current)?.parent ?? props.goalId;
    setFocus(parent);
    animateTo(fitTo(parent));
    return true;
  }

  function reveal(key: string) {
    const item = layout().byKey.get(key);
    if (!item) return;
    const v = view();
    const target = ensureVisible(
      cam,
      { x: item.x, y: item.y - 40, w: item.w, h: item.h + 40 },
      v.w,
      v.h,
      48,
    );
    if (target.x !== cam.x || target.y !== cam.y) animateTo(target, metrics.panMs);
  }

  // ------------------------------------------------------------------ set up

  onMount(() => {
    let alive = true;
    void (async () => {
      // Pixi draws words on a canvas: the faces must be loaded before the first frame.
      await Promise.all(
        [
          `${metrics.fwItem} ${metrics.fsCounter}px ${theme.fonts.count}`,
          `${metrics.fwRegular} ${metrics.fsStep}px ${theme.fonts.text}`,
          `${metrics.fwStrong} ${metrics.fsStep}px ${theme.fonts.text}`,
          `${metrics.fwRegular} ${metrics.fsMeta}px ${theme.fonts.mono}`,
          `${metrics.fwItem} ${metrics.fsMeta}px ${theme.fonts.mono}`,
        ].map((font) => document.fonts?.load(font).catch(() => [])),
      );
      await document.fonts?.ready;
      const created = await MapScene.create(host, theme);
      if (!alive) {
        created.destroy();
        return;
      }
      scene = created;
      scene.render(untrack(model));
      const v = view();
      const l = untrack(layout);
      const root = l.byKey.get(props.goalId);
      applyCamera(
        root
          ? opening(
              padded(l.bounds),
              root,
              v.w,
              v.h,
              props.touch ? 24 : 56,
              props.touch ? metrics.openScalePhone : metrics.openScale,
              bottomReserve(),
            )
          : fit(padded(l.bounds), v.w, v.h, 56, 1, bottomReserve()),
      );
      setReady(true);
    })();
    if (import.meta.env.DEV) {
      // Browser checks only (dev server): where things are on screen.
      (globalThis as { __mapta_map?: unknown }).__mapta_map = {
        items: () =>
          layout().items.map((it) => {
            const a = toScreen(cam, it.x, it.y);
            const r = host.getBoundingClientRect();
            return {
              key: it.key,
              kind: it.kind,
              title: it.id ? titleOf(app.store.snapshot(), it.id) : '',
              x: r.left + a.x,
              y: r.top + a.y,
              w: it.w * cam.scale,
              h: it.h * cam.scale,
              dots: it.orbit
                ? orbitDots(it).map((d) => {
                    const s = toScreen(cam, d.x, d.y);
                    return { x: r.left + s.x, y: r.top + s.y };
                  })
                : [],
            };
          }),
        camera: () => cam,
        focus,
        /** Milliseconds per frame while the camera moves: [scene only, whole applyCamera]. */
        panCost: (n = 30) => {
          if (!scene) return [-1, -1];
          const gl = (scene.app.renderer as { gl?: WebGLRenderingContext }).gl;
          const start = cam;
          let t = performance.now();
          for (let i = 0; i < n; i++) {
            scene.setCamera({ ...start, x: start.x + i * 3 });
            scene.app.render();
            gl?.finish();
          }
          const sceneOnly = (performance.now() - t) / n;
          t = performance.now();
          for (let i = 0; i < n; i++) {
            applyCamera({ ...start, x: start.x - i * 3 });
            scene.app.render();
            gl?.finish();
          }
          const whole = (performance.now() - t) / n;
          applyCamera(start);
          return [sceneOnly, whole];
        },
        /** Frame rate of a camera pan on rAF: `full` goes through applyCamera, else the scene only. */
        panLoop: (n: number, full: boolean) =>
          new Promise<number>((done) => {
            const start = cam;
            const times: number[] = [];
            let i = 0;
            const loop = (t: number) => {
              times.push(t);
              const next = { ...start, x: start.x + Math.sin(i / 15) * 200 };
              if (full) applyCamera(next);
              else scene?.setCamera(next);
              if (++i < n) requestAnimationFrame(loop);
              else {
                applyCamera(start);
                done(
                  (1000 * (times.length - 1)) / ((times.at(-1) as number) - (times[0] as number)),
                );
              }
            };
            requestAnimationFrame(loop);
          }),
        /** Average milliseconds to draw one frame, over `n` frames. */
        renderMs: (n = 30) => {
          if (!scene) return -1;
          const start = performance.now();
          const gl = (scene.app.renderer as { gl?: WebGLRenderingContext }).gl;
          for (let i = 0; i < n; i++) {
            scene.app.render();
            gl?.finish();
          }
          return (performance.now() - start) / n;
        },
      };
    }
    const onWheel = (e: WheelEvent) => onWheelEvent(e);
    host.addEventListener('wheel', onWheel, { passive: false });
    const resize = new ResizeObserver(() => {
      scene?.resize();
      drawMini();
    });
    resize.observe(host);
    onCleanup(() => {
      alive = false;
      cancelAnimationFrame(frame);
      clearTimeout(miniFrame);
      host.removeEventListener('wheel', onWheel);
      resize.disconnect();
      scene?.destroy();
      scene = undefined;
    });
  });

  createEffect(
    on(model, (m) => {
      if (!ready()) return;
      scene?.render(m);
      if (!m.layout.byKey.has(untrack(focus))) setFocus(props.goalId);
      drawMini();
    }),
  );

  createEffect(() => {
    if (!ready()) return;
    scene?.setOverlay({
      selected: props.selected,
      hover: hover(),
      focus: focus() === props.goalId ? undefined : focus(),
      drop: drop(),
      drag: drag(),
    });
  });

  // Selection from the list or the panel: bring it into view.
  createEffect(
    on(
      () => props.selected,
      (id) => {
        if (ready()) reveal(id);
      },
      { defer: true },
    ),
  );

  // ------------------------------------------------------------------ pointer

  const pointers = new Map<number, { x: number; y: number }>();
  let press:
    | { x: number; y: number; item?: MapItem; moved: boolean; mode: 'tap' | 'pan' | 'drag' }
    | undefined;
  let pinch: { dist: number; mid: { x: number; y: number } } | undefined;
  let lastTap: { key: string; time: number } | undefined;

  const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
    const r = host.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function onPointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('.map__ui')) return;
    host.focus({ preventScroll: true });
    host.setPointerCapture(e.pointerId);
    const p = local(e);
    // A new gesture starts with the primary pointer: forget any that never reported their end.
    if (e.isPrimary) pointers.clear();
    pointers.set(e.pointerId, p);
    cancelAnimationFrame(frame);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
      press = undefined;
      return;
    }
    const w = toWorld(cam, p.x, p.y);
    press = { ...p, item: hitTest(layout(), w.x, w.y), moved: false, mode: 'tap' };
  }

  function onPointerMove(e: PointerEvent) {
    const p = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);

    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let next = zoomAt(cam, mid.x, mid.y, dist / pinch.dist);
      next = { ...next, x: next.x + mid.x - pinch.mid.x, y: next.y + mid.y - pinch.mid.y };
      pinch = { dist, mid };
      applyCamera(next);
      return;
    }

    if (!press) {
      if (e.pointerType === 'mouse') hoverAt(p);
      return;
    }
    const dx = p.x - press.x;
    const dy = p.y - press.y;
    if (!press.moved && Math.hypot(dx, dy) < DRAG_START) return;
    if (!press.moved) {
      press.moved = true;
      const draggable =
        e.pointerType === 'mouse' && press.item?.kind === 'node' && press.item.id !== undefined;
      press.mode = draggable ? 'drag' : 'pan';
    }
    if (press.mode === 'pan') {
      applyCamera({ ...cam, x: cam.x + e.movementX, y: cam.y + e.movementY });
      return;
    }
    // Dragging a node onto another one: a new parent (§5 «Карта», 7).
    const item = press.item as MapItem;
    setDrag({ key: item.key, dx: dx / cam.scale, dy: dy / cam.scale });
    const w = toWorld(cam, p.x, p.y);
    const target = layout().items.find(
      (it) =>
        (it.kind === 'node' || it.kind === 'goal') &&
        it.key !== item.key &&
        !isInside(layout(), it.key, item.key) &&
        w.x >= it.x &&
        w.x <= it.x + it.w &&
        w.y >= it.y &&
        w.y <= it.y + it.h,
    );
    setDrop(
      target?.id
        ? { key: target.key, ok: canMove(app.store.snapshot(), item.id as Id, target.id).ok }
        : undefined,
    );
  }

  function onPointerUp(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = undefined;
    const p = press;
    press = undefined;
    if (!p) return;
    if (p.mode === 'drag') return finishDrag(p.item as MapItem);
    if (p.moved) return;
    tap(p.item, e.pointerType !== 'mouse');
  }

  function finishDrag(item: MapItem) {
    const target = drop();
    setDrag(undefined);
    setDrop(undefined);
    const targetItem = target ? layout().byKey.get(target.key) : undefined;
    if (!targetItem?.id || !item.id) return;
    const s = app.store.snapshot();
    const check = canMove(s, item.id, targetItem.id);
    if (!check.ok) {
      pushToast({ text: check.error.message });
      return;
    }
    const [id, parent] = [item.id, targetItem.id];
    void withUndo(app, strings.map.moved(titleOf(s, id), titleOf(s, parent)), [
      () => app.commands.move(id, parent),
    ]);
  }

  function tap(item: MapItem | undefined, touch: boolean) {
    if (!item) return;
    // Double tap on a phone; a mouse double click comes as `dblclick` (onDblClick below).
    const now = performance.now();
    const double = touch && lastTap && lastTap.key === item.key && now - lastTap.time < DOUBLE_MS;
    lastTap = { key: item.key, time: now };
    if (item.kind === 'done') {
      const parent = item.parent as Id;
      const set = new Set(unfolded());
      if (set.has(parent)) set.delete(parent);
      else set.add(parent);
      setUnfolded(set);
      return;
    }
    if (item.kind === 'add') {
      startAdding({ parent: item.parent as Id });
      return;
    }
    if (!item.id) return;
    if (double) {
      enter(item.key);
      return;
    }
    props.onSelect(item.id);
    if (touch && props.onOpen) props.onOpen(item.id);
  }

  function hoverAt(p: { x: number; y: number }) {
    const w = toWorld(cam, p.x, p.y);
    const m = model();
    for (const item of m.layout.items) {
      const days = item.orbit ? m.orbits.get(item.key) : undefined;
      if (!days) continue;
      if (w.x < item.x - 10 || w.x > item.x + item.w + 10 || w.y < item.y - 40 || w.y > item.y)
        continue;
      const i = dotAt(orbitDots(item, days.length), w.x, w.y, 4 / cam.scale);
      if (i >= 0) {
        const dot = orbitDots(item, days.length)[i] as { x: number; y: number };
        const s = toScreen(cam, dot.x, dot.y);
        setTip({ left: s.x, top: s.y, day: days[i] as OrbitDay });
        setHover(undefined);
        host.style.cursor = 'default';
        return;
      }
    }
    setTip(undefined);
    const item = hitTest(m.layout, w.x, w.y);
    const key = item && item.kind !== 'input' ? item.key : undefined;
    if (key !== hover()) setHover(key);
    host.style.cursor = key ? 'pointer' : 'grab';
  }

  function onWheelEvent(e: WheelEvent) {
    e.preventDefault();
    const p = local(e);
    const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50);
    if (e.ctrlKey || e.metaKey || mouseWheel) {
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      cancelAnimationFrame(frame);
      applyCamera(zoomAt(cam, p.x, p.y, factor));
    } else {
      applyCamera({ ...cam, x: cam.x - e.deltaX, y: cam.y - e.deltaY });
    }
  }

  // ------------------------------------------------------------------ adding

  function startAdding(state: AddState) {
    setDraft('');
    setAdding(state);
    // eslint-disable-next-line solid/reactivity -- runs once, after the DOM update
    queueMicrotask(() => {
      input?.focus();
      reveal(`input:${state.parent}`);
    });
  }

  async function submit() {
    const state = adding();
    const title = draft().trim();
    if (!state) return;
    if (title === '') return stopAdding();
    const result = await app.commands.createNode({ parent: state.parent, title, type: 'task' });
    if (!result.ok) {
      pushToast({ text: result.error.message });
      return;
    }
    const created = result.events.find((ev: MaptaEvent) => ev.type === 'node.created');
    setDraft('');
    if (created) setAdding(added(state, created.target));
    // eslint-disable-next-line solid/reactivity -- runs once, after the DOM update
    queueMicrotask(() => reveal(`input:${state.parent}`));
  }

  function stopAdding() {
    setAdding(null);
    host.focus({ preventScroll: true });
  }

  function onInputKey(e: KeyboardEvent) {
    const state = adding();
    if (!state) return;
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      stopAdding();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const s = app.store.snapshot();
      const next = e.shiftKey ? outdent(s, props.goalId, state) : indent(s, state);
      if (next) {
        setAdding(next);
        // eslint-disable-next-line solid/reactivity -- runs once, after the DOM update
        queueMicrotask(() => {
          input?.focus();
          reveal(`input:${next.parent}`);
        });
      } else pushToast({ text: strings.list.cantNest });
    }
  }

  const inputBox = createMemo(() => {
    camTick();
    const state = adding();
    const item = state ? layout().byKey.get(`input:${state.parent}`) : undefined;
    if (!item) return undefined;
    const a = toScreen(cam, item.x, item.y);
    return {
      left: a.x,
      top: a.y,
      width: item.w * cam.scale,
      height: item.h * cam.scale,
      font: 14 * cam.scale,
    };
  });

  // ------------------------------------------------------------------ keys

  async function onKey(e: KeyboardEvent) {
    const s = app.store.snapshot();
    const sel = props.selected;
    const item = layout().byKey.get(sel);
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const to = step(layout(), item ? sel : props.goalId, e.key as Arrow);
      const id = layout().byKey.get(to)?.id;
      if (id) props.onSelect(id);
      return;
    }
    switch (e.key) {
      case 'Enter': {
        e.preventDefault();
        if (e.shiftKey) return enter(sel);
        const node = s.byId[sel];
        if (!node || node.id === props.goalId || node.parent === null) {
          return startAdding({ parent: props.goalId });
        }
        return startAdding({ parent: node.parent, prev: node.id });
      }
      case 'Tab': {
        e.preventDefault();
        const node = s.byId[sel];
        if (e.shiftKey) {
          const parent = node?.parent ? s.byId[node.parent] : undefined;
          if (parent && parent.parent !== null)
            return startAdding({ parent: parent.parent, prev: parent.id });
          return startAdding({ parent: props.goalId });
        }
        if (canHoldSteps(node)) return startAdding({ parent: sel });
        pushToast({ text: strings.list.cantNest });
        return;
      }
      case ' ': {
        e.preventDefault();
        const action = spaceAction(s, sel, date);
        const title = s.byId[sel]?.title ?? '';
        if (action === 'close') {
          const r = await withUndo(app, strings.toast.done(title), [
            () => app.commands.close(sel, 'done'),
          ]);
          if (r.ok) buzz();
        } else if (action === 'reopen') await app.commands.reopen(sel);
        else if (action === 'mark') {
          const r = await withUndo(app, strings.toast.done(title), [
            () => app.commands.markDone(sel, {}),
          ]);
          if (r.ok) buzz();
        }
        return;
      }
      case '?':
        e.preventDefault();
        setKeysOpen(!keysOpen());
        return;
      case 'Escape':
        if (keysOpen()) {
          e.preventDefault();
          setKeysOpen(false);
          return;
        }
        if (back()) e.preventDefault();
        return;
      case 'Delete':
      case 'Backspace': {
        const node = s.byId[sel];
        if (!node || node.id === props.goalId) return;
        e.preventDefault();
        const r = await app.commands.remove(sel);
        if (!r.ok) return pushToast({ text: r.error.message });
        app.notices.push({ kind: 'removed', node: sel });
        props.onSelect(node.parent ?? props.goalId);
        return;
      }
      case '+':
      case '=':
        return zoomBy(ZOOM.step);
      case '-':
        return zoomBy(1 / ZOOM.step);
    }
  }

  // ------------------------------------------------------------------ minimap

  let miniFrame = 0;
  let miniLast = 0;
  /** The items drawn once per layout; each camera move only draws the view box over them. */
  let miniBase: { canvas: HTMLCanvasElement; layout: unknown; w: number; h: number } | undefined;
  let miniMap = { k: 1, ox: 0, oy: 0 };
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

  function miniBackground(W: number, H: number, dpr: number): HTMLCanvasElement {
    const l = untrack(layout);
    if (miniBase && miniBase.layout === l && miniBase.w === W && miniBase.h === H) {
      return miniBase.canvas;
    }
    const canvas = document.createElement('canvas');
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const b = l.bounds;
    const k = Math.min((W - 12) / Math.max(b.w, 1), (H - 12) / Math.max(b.h + 40, 1));
    const ox = (W - b.w * k) / 2 - b.x * k;
    const oy = (H - (b.h + 40) * k) / 2 - (b.y - 40) * k;
    const p = palette;
    for (const it of l.items) {
      ctx.fillStyle = hex(it.kind === 'goal' ? p.ink : it.kind === 'done' ? p.stack2 : p.curve);
      ctx.fillRect(ox + it.x * k, oy + it.y * k, Math.max(2, it.w * k), Math.max(2, it.h * k));
    }
    miniMap = { k, ox, oy };
    miniBase = { canvas, layout: l, w: W, h: H };
    return canvas;
  }

  function drawMini() {
    if (miniFrame) return;
    // At most ~12 times a second while the camera moves.
    const wait = Math.max(0, 80 - (performance.now() - miniLast));
    miniFrame = window.setTimeout(() => {
      requestAnimationFrame(() => {
        miniFrame = 0;
        miniLast = performance.now();
        if (!mini || !host) return;
        const ctx = mini.getContext('2d');
        if (!ctx) return;
        const dpr = globalThis.devicePixelRatio || 1;
        const W = mini.clientWidth;
        const H = mini.clientHeight;
        // Hidden (the phone has no minimap): nothing to draw.
        if (W === 0 || H === 0) return;
        if (mini.width !== W * dpr) {
          mini.width = W * dpr;
          mini.height = H * dpr;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, mini.width, mini.height);
        ctx.drawImage(miniBackground(W, H, dpr), 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const v = viewRect(cam, host.clientWidth, host.clientHeight);
        ctx.strokeStyle = hex(palette.accent);
        ctx.lineWidth = metrics.lineStrong;
        ctx.strokeRect(
          miniMap.ox + v.x * miniMap.k,
          miniMap.oy + v.y * miniMap.k,
          v.w * miniMap.k,
          v.h * miniMap.k,
        );
      });
    }, wait);
  }

  function onMini(e: PointerEvent) {
    if (e.type === 'pointerdown') mini.setPointerCapture(e.pointerId);
    else if (!(e.buttons & 1)) return;
    const r = mini.getBoundingClientRect();
    const wx = (e.clientX - r.left - miniMap.ox) / miniMap.k;
    const wy = (e.clientY - r.top - miniMap.oy) / miniMap.k;
    const v = view();
    applyCamera({ ...cam, x: v.w / 2 - wx * cam.scale, y: v.h / 2 - wy * cam.scale });
  }

  // ------------------------------------------------------------------ view

  const crumbs = createMemo(() => {
    const l = layout();
    const path: MapItem[] = [];
    let key: string | undefined = focus();
    while (key !== undefined) {
      const item = l.byKey.get(key);
      if (!item) break;
      path.unshift(item);
      key = item.parent;
    }
    return path;
  });

  const tipVia = (day: OrbitDay) => [
    ...new Set(day.sources.filter((s) => s.via).map((s) => titleOf(app.store.snapshot(), s.via))),
  ];

  const goalTitle = () => titleOf(app.store.snapshot(), props.goalId);

  /** The goal's title, then the branches entered; long names end in "…" (full in the tooltip). */
  // The goal's own title is at the root of the map: the way shows only inside a branch.
  const crumbNav = () => (
    <Show when={crumbs().length > 1}>
      <nav class="map__ui map__crumbs" aria-label={strings.map.crumbs}>
        <For each={crumbs()}>
          {(item, i) => (
            <>
              <Show when={i() > 0}>
                <span aria-hidden="true">›</span>
              </Show>
              <button
                type="button"
                class="map__crumb"
                aria-current={i() === crumbs().length - 1 ? 'location' : undefined}
                title={titleOf(app.store.snapshot(), item.id)}
                onClick={() => {
                  setFocus(item.key);
                  animateTo(fitTo(item.key));
                }}
              >
                {titleOf(app.store.snapshot(), item.id)}
              </button>
            </>
          )}
        </For>
      </nav>
    </Show>
  );

  return (
    <div
      ref={host}
      class="map"
      classList={{ 'map--touch': !!props.touch }}
      tabindex="0"
      role="application"
      aria-label={strings.map.label(goalTitle())}
      aria-describedby="map-keys-hint"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDblClick={(e) => {
        if ((e.target as HTMLElement).closest('.map__ui')) return;
        const p = local(e);
        const w = toWorld(cam, p.x, p.y);
        const item =
          hitTest(layout(), w.x, w.y) ?? (lastTap ? layout().byKey.get(lastTap.key) : undefined);
        if (item?.id) enter(item.key);
      }}
      onPointerLeave={() => {
        if (!press) {
          setHover(undefined);
          setTip(undefined);
        }
      }}
      onKeyDown={(e) => {
        if (e.target === host) void onKey(e);
      }}
    >
      <Show when={!ready()}>
        <p class="map__loading">{strings.map.loading}</p>
      </Show>

      <Show
        when={!props.crumbsHost}
        fallback={<Portal mount={props.crumbsHost}>{crumbNav()}</Portal>}
      >
        {crumbNav()}
      </Show>

      <Show when={inputBox()}>
        {(box) => (
          <input
            ref={input}
            class="map__ui map__input"
            style={{
              left: `${box().left}px`,
              top: `${box().top}px`,
              width: `${box().width}px`,
              height: `${box().height}px`,
              'font-size': `${box().font}px`,
            }}
            aria-label={strings.list.inputLabel}
            aria-describedby="map-input-hint"
            value={draft()}
            onInput={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={onInputKey}
            onBlur={() => {
              setTimeout(() => {
                if (document.activeElement !== input && draft().trim() === '') setAdding(null);
              });
            }}
          />
        )}
      </Show>
      <span id="map-keys-hint" class="visually-hidden">
        {strings.map.keysHint}
      </span>
      <span id="map-input-hint" class="visually-hidden">
        {strings.list.inputHint}
      </span>

      <Show when={tip()}>
        {(t) => (
          <div
            class="map__tip"
            role="tooltip"
            style={{ left: `${t().left}px`, top: `${t().top}px` }}
          >
            <Show when={t().day.photo}>
              <span class="map__tip-photo">{strings.map.tipPhoto}</span>
            </Show>
            <span class="map__tip-text">
              <b>
                {strings.map.tipDate(
                  strings.weekdays[weekdayOf(t().day.date)],
                  shortDate(t().day.date),
                )}
              </b>
              <Show when={t().day.lit} fallback={<span>{strings.map.tipEmpty}</span>}>
                <Show when={t().day.note}>
                  <span>{t().day.note}</span>
                </Show>
                <For each={tipVia(t().day)}>
                  {(title) => <span>{strings.map.tipVia(title)}</span>}
                </For>
              </Show>
            </span>
          </div>
        )}
      </Show>

      <Show when={!props.touch}>
        {/* Key hints folded into a button in the corner; "?" opens them too. */}
        <div ref={keysWrap} class="map__ui map__keys-wrap">
          <Show when={keysOpen()}>
            <ul id="map-keys" class="map__keys" aria-label={strings.map.keys}>
              <For each={strings.map.keyList}>
                {(k) => (
                  <li>
                    <kbd>{k.key}</kbd> {k.label}
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <button
            type="button"
            class="map__keys-toggle"
            aria-expanded={keysOpen()}
            aria-controls="map-keys"
            onClick={() => setKeysOpen(!keysOpen())}
          >
            <kbd>?</kbd> {strings.map.keys}
          </button>
        </div>
      </Show>

      <div ref={corner} class="map__ui map__corner">
        <canvas
          ref={mini}
          class="map__mini"
          classList={{ 'map__mini--hidden': treeShown() }}
          role="img"
          aria-label={strings.map.minimap}
          onPointerDown={onMini}
          onPointerMove={onMini}
        />
        <div class="map__zoom">
          <button
            type="button"
            aria-label={strings.map.zoomOut}
            onClick={() => zoomBy(1 / ZOOM.step)}
          >
            −
          </button>
          <button
            type="button"
            class="map__percent"
            aria-label={strings.map.zoomResetLabel}
            onClick={() => {
              const v = view();
              animateTo(zoomAt(cam, v.w / 2, v.h / 2, 1 / cam.scale), metrics.panMs);
            }}
          >
            {strings.map.zoomReset(Math.round((camTick(), cam.scale) * 100))}
          </button>
          <button type="button" aria-label={strings.map.zoomIn} onClick={() => zoomBy(ZOOM.step)}>
            +
          </button>
          <button type="button" class="map__fit" onClick={() => animateTo(fitTo(focus()))}>
            {strings.map.fit}
          </button>
        </div>
      </div>

      <p class="visually-hidden" aria-live="polite">
        {strings.map.selected(titleOf(app.store.snapshot(), props.selected))}
      </p>
    </div>
  );
}
