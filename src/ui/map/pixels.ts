/**
 * Pixel arithmetic of the map canvas: words drawn at the size they are shown,
 * the world (and the cached picture) on whole device pixels, the canvas backing store matching
 * the pixels the browser shows it on. Pure; tested in Node.
 */

/** Words are rasterised at zoom × device pixel ratio, within these bounds. */
export const LABEL_RES_MIN = 0.5;
export const LABEL_RES_MAX = 4;

/**
 * Texture pixels per map pixel for the words at this zoom: one texture pixel
 * per screen pixel, so the words are neither shrunk (grainy, there are no
 * mipmaps) nor stretched (soft).
 */
export function labelResolution(scale: number, dpr: number): number {
  return Math.min(LABEL_RES_MAX, Math.max(LABEL_RES_MIN, scale * dpr));
}

/**
 * The world position that puts the map point `origin` on a whole device
 * pixel, moving the world by less than half a device pixel. While the map is
 * a cached picture, `origin` is its top left (whole map units, as Pixi floors
 * them); drawn live, it is the world's own origin `{ x: 0, y: 0 }`, so a pan
 * moves everything by whole pixels and no word jumps against its card.
 */
export function snapWorld(
  cam: { x: number; y: number; scale: number },
  origin: { x: number; y: number },
  dpr: number,
): { x: number; y: number } {
  const snap = (at: number, from: number) => {
    const left = at + from * cam.scale;
    return at + Math.round(left * dpr) / dpr - left;
  };
  return { x: snap(cam.x, origin.x), y: snap(cam.y, origin.y) };
}

/**
 * Backing-store size of the canvas, in device pixels. `device` is what the
 * browser reports as `devicePixelContentBoxSize` (the box snapped to device
 * pixels, where supported); it is trusted only when it agrees with the CSS
 * size within a pixel, since emulated screens report CSS pixels there.
 */
export function backingSize(css: number, dpr: number, device?: number): number {
  const fromCss = Math.max(1, Math.round(css * dpr));
  if (device === undefined || !(device > 0)) return fromCss;
  return Math.abs(device - css * dpr) <= 1 ? device : fromCss;
}
