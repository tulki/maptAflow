import { describe, expect, it } from 'vitest';
import { backingSize, labelResolution, LABEL_RES_MAX, LABEL_RES_MIN, snapWorld } from './pixels';

describe('labelResolution', () => {
  it('is one texture pixel per screen pixel', () => {
    expect(labelResolution(0.6, 1)).toBeCloseTo(0.6);
    expect(labelResolution(0.6, 2)).toBeCloseTo(1.2);
    expect(labelResolution(1, 1.25)).toBe(1.25);
    expect(labelResolution(2.5, 1)).toBe(2.5);
  });

  it('stays within bounds', () => {
    expect(labelResolution(0.1, 1)).toBe(LABEL_RES_MIN);
    expect(labelResolution(2.5, 2)).toBe(LABEL_RES_MAX);
  });
});

describe('snapWorld', () => {
  const onDevicePixels = (v: number, dpr: number) =>
    expect(Math.abs(v * dpr - Math.round(v * dpr))).toBeLessThan(1e-9);

  it('puts the start of the cached picture on a whole device pixel', () => {
    for (const dpr of [1, 1.25, 1.5, 2, 3]) {
      for (const cam of [
        { x: 335.742, y: 54.153, scale: 0.7 },
        { x: -58.667, y: 12.5, scale: 0.4375 },
        { x: 170.506, y: -542.023, scale: 2.5 },
      ]) {
        const origin = { x: -37, y: -61 };
        const at = snapWorld(cam, origin, dpr);
        onDevicePixels(at.x + origin.x * cam.scale, dpr);
        onDevicePixels(at.y + origin.y * cam.scale, dpr);
        // Never more than half a device pixel away from the camera.
        expect(Math.abs(at.x - cam.x)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
        expect(Math.abs(at.y - cam.y)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
      }
    }
  });

  it('drawn live, puts the world itself on whole device pixels', () => {
    for (const dpr of [1, 1.25, 1.5, 2]) {
      const origin = { x: 0, y: 0 };
      const cam = { x: 335.742, y: 54.153, scale: 0.7 };
      // A slow pan: 0.3 CSS px a frame.
      for (let i = 0; i < 20; i++) {
        const at = snapWorld({ ...cam, x: cam.x + 0.3 * i }, origin, dpr);
        onDevicePixels(at.x, dpr);
        onDevicePixels(at.y, dpr);
        expect(Math.abs(at.x - (cam.x + 0.3 * i))).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
      }
    }
  });

  it('keeps a position that is already on the grid', () => {
    expect(snapWorld({ x: 100, y: 20, scale: 1 }, { x: -10, y: -5 }, 2)).toEqual({ x: 100, y: 20 });
  });
});

describe('backingSize', () => {
  it('rounds the CSS size at the device pixel ratio', () => {
    expect(backingSize(1000, 1.25)).toBe(1250);
    expect(backingSize(1000.796875, 1.25)).toBe(1251);
    expect(backingSize(0, 2)).toBe(1);
  });

  it('takes the snapped device-pixel box when it agrees with the CSS size', () => {
    expect(backingSize(1000.8, 1.25, 1251)).toBe(1251);
    expect(backingSize(1001.328125, 1.5, 1501)).toBe(1501);
  });

  it('ignores a device-pixel box in CSS pixels (emulated screens)', () => {
    expect(backingSize(1000, 1.25, 1000)).toBe(1250);
    expect(backingSize(1000, 2, 0)).toBe(2000);
  });
});
