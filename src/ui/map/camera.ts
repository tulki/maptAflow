/** The map camera: screen = world × scale + offset. Pure; tested in Node. */
import type { Rect } from './layout';

export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export const ZOOM = { min: 0.15, max: 2.5, step: 1.25 } as const;

export const clampScale = (scale: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, scale));

export function toWorld(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - cam.x) / cam.scale, y: (sy - cam.y) / cam.scale };
}

export function toScreen(cam: Camera, wx: number, wy: number): { x: number; y: number } {
  return { x: wx * cam.scale + cam.x, y: wy * cam.scale + cam.y };
}

/**
 * Fit a world rect into the view with padding, never zooming past 100%.
 * `bottom` is kept free at the bottom of the view (the minimap, the zoom and
 * the key hints sit there): the rect is fitted into the space above it.
 */
export function fit(
  rect: Rect,
  viewW: number,
  viewH: number,
  pad = 48,
  maxScale = 1,
  bottom = 0,
): Camera {
  const w = Math.max(rect.w, 1);
  const h = Math.max(rect.h, 1);
  const areaH = Math.max(1, viewH - bottom);
  const scale = clampScale(Math.min(maxScale, (viewW - pad * 2) / w, (areaH - pad * 2) / h));
  return {
    scale,
    x: (viewW - w * scale) / 2 - rect.x * scale,
    y: (areaH - h * scale) / 2 - rect.y * scale,
  };
}

/** Is the whole rect on screen with this camera? */
export function shows(cam: Camera, rect: Rect, viewW: number, viewH: number): boolean {
  const a = toScreen(cam, rect.x, rect.y);
  const b = toScreen(cam, rect.x + rect.w, rect.y + rect.h);
  return a.x >= 0 && a.y >= 0 && b.x <= viewW && b.y <= viewH;
}

/** Zoom by `factor` keeping the screen point (sx, sy) still. */
export function zoomAt(cam: Camera, sx: number, sy: number, factor: number): Camera {
  const scale = clampScale(cam.scale * factor);
  const k = scale / cam.scale;
  return { scale, x: sx - (sx - cam.x) * k, y: sy - (sy - cam.y) * k };
}

/** Smallest pan that brings a world rect into view with a margin. */
export function ensureVisible(
  cam: Camera,
  rect: Rect,
  viewW: number,
  viewH: number,
  margin = 32,
): Camera {
  const a = toScreen(cam, rect.x, rect.y);
  const b = toScreen(cam, rect.x + rect.w, rect.y + rect.h);
  let dx = 0;
  let dy = 0;
  if (a.x < margin) dx = margin - a.x;
  else if (b.x > viewW - margin) dx = viewW - margin - b.x;
  if (a.y < margin) dy = margin - a.y;
  else if (b.y > viewH - margin) dy = viewH - margin - b.y;
  return { ...cam, x: cam.x + dx, y: cam.y + dy };
}

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Camera between `a` and `b` at time `t` in 0…1, eased; zoom moves in log space. */
export function between(a: Camera, b: Camera, t: number): Camera {
  const e = easeOutCubic(Math.min(1, Math.max(0, t)));
  const scale = Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * e);
  // Keep the world point at the view centre moving in a straight line.
  return { scale, x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
}

/** The world rect the view shows. */
export function viewRect(cam: Camera, viewW: number, viewH: number): Rect {
  const tl = toWorld(cam, 0, 0);
  return { x: tl.x, y: tl.y, w: viewW / cam.scale, h: viewH / cam.scale };
}

/**
 * First view of a map: the whole tree as «Вписать» shows it (the `bottom`
 * band kept free) if it is readable at `minScale`, else `leftScale` with the
 * root on the left, centred on it vertically.
 */
export function opening(
  bounds: Rect,
  root: Rect,
  viewW: number,
  viewH: number,
  pad = 48,
  minScale = 0.9,
  bottom = 0,
  leftScale = minScale,
): Camera {
  const whole = fit(bounds, viewW, viewH, pad, 1, bottom);
  if (whole.scale >= minScale) return whole;
  const scale = Math.min(1, leftScale);
  return {
    scale,
    x: pad - root.x * scale,
    y: (viewH - bottom) / 2 - (root.y + root.h / 2) * scale,
  };
}
