import { describe, expect, it } from 'vitest';
import {
  between,
  opening,
  shows,
  clampScale,
  ensureVisible,
  fit,
  toScreen,
  toWorld,
  viewRect,
  ZOOM,
  zoomAt,
} from './camera';

describe('map camera', () => {
  it('converts between screen and world', () => {
    const cam = { x: 10, y: 20, scale: 2 };
    expect(toScreen(cam, 5, 5)).toEqual({ x: 20, y: 30 });
    expect(toWorld(cam, 20, 30)).toEqual({ x: 5, y: 5 });
    expect(viewRect(cam, 200, 100)).toEqual({ x: -5, y: -10, w: 100, h: 50 });
  });

  it('fits a rect in the middle without passing 100%', () => {
    const small = fit({ x: 0, y: 0, w: 100, h: 50 }, 1000, 800);
    expect(small.scale).toBe(1);
    expect(toScreen(small, 50, 25)).toEqual({ x: 500, y: 400 });
    const big = fit({ x: 100, y: 0, w: 4000, h: 1000 }, 1000, 800, 50);
    expect(big.scale).toBeCloseTo(900 / 4000);
    const centre = toScreen(big, 2100, 500);
    expect(centre.x).toBeCloseTo(500);
    expect(centre.y).toBeCloseTo(400);
  });

  it('zooms around a point and clamps', () => {
    const cam = zoomAt({ x: 0, y: 0, scale: 1 }, 100, 100, 2);
    expect(cam.scale).toBe(2);
    expect(toWorld(cam, 100, 100)).toEqual({ x: 100, y: 100 });
    expect(clampScale(100)).toBe(ZOOM.max);
    expect(clampScale(0)).toBe(ZOOM.min);
  });

  it('pans just enough to show a rect', () => {
    const cam = { x: 0, y: 0, scale: 1 };
    expect(ensureVisible(cam, { x: 10, y: 10, w: 20, h: 20 }, 500, 500, 0)).toEqual(cam);
    expect(ensureVisible(cam, { x: 600, y: 10, w: 100, h: 20 }, 500, 500, 20).x).toBe(-220);
    expect(ensureVisible(cam, { x: 10, y: -50, w: 20, h: 20 }, 500, 500, 20).y).toBe(70);
  });

  it('opens with the whole tree when readable, else the root on the left', () => {
    const root = { x: 0, y: 400, w: 200, h: 80 };
    expect(opening({ x: 0, y: 0, w: 400, h: 300 }, root, 1000, 800)).toEqual(
      fit({ x: 0, y: 0, w: 400, h: 300 }, 1000, 800),
    );
    const big = opening({ x: 0, y: 0, w: 3000, h: 900 }, root, 1000, 800, 40);
    expect(big.scale).toBe(0.9);
    expect(toScreen(big, 0, 440)).toEqual({ x: 40, y: 400 });
    // Fitted like «Вписать» down to 50%; a bigger tree opens at 75% with the root on the left.
    const mid = { x: 0, y: 0, w: 1400, h: 900 };
    expect(opening(mid, root, 1000, 800, 40, 0.5, 100, 0.75)).toEqual(
      fit(mid, 1000, 800, 40, 1, 100),
    );
    expect(
      opening({ x: 0, y: 0, w: 4000, h: 900 }, root, 1000, 800, 40, 0.5, 100, 0.75).scale,
    ).toBe(0.75);
  });

  it('keeps the bottom free when asked and tells whether a rect is on screen', () => {
    const rect = { x: 0, y: 0, w: 400, h: 400 };
    const cam = fit(rect, 1000, 800, 40, 1, 200);
    expect(cam.scale).toBe(1);
    expect(toScreen(cam, 0, 400).y).toBeLessThanOrEqual(600);
    expect(shows(cam, rect, 1000, 600)).toBe(true);
    const tight = fit({ x: 0, y: 0, w: 400, h: 800 }, 1000, 800, 40, 1, 200);
    expect(toScreen(tight, 0, 800).y).toBeCloseTo(600 - 40);
    expect(shows({ x: 0, y: 0, scale: 1 }, { x: 900, y: 0, w: 200, h: 10 }, 1000, 800)).toBe(false);
    const open = opening(
      { x: 0, y: 0, w: 3000, h: 900 },
      { x: 0, y: 400, w: 200, h: 80 },
      1000,
      800,
      40,
      0.9,
      200,
    );
    expect(toScreen(open, 0, 440).y).toBe(300);
  });

  it('eases between two cameras', () => {
    const a = { x: 0, y: 0, scale: 1 };
    const b = { x: 100, y: 50, scale: 4 };
    expect(between(a, b, 0)).toEqual(a);
    expect(between(a, b, 1)).toEqual(b);
    const mid = between(a, b, 0.5);
    expect(mid.x).toBeGreaterThan(50);
    expect(mid.scale).toBeGreaterThan(1);
    expect(mid.scale).toBeLessThan(4);
  });
});
