import { describe, expect, it } from 'vitest';
import { dashes, roundedRectPoints } from './dash';

describe('dashed outlines', () => {
  it('walks a rounded rectangle and closes it', () => {
    const pts = roundedRectPoints(0, 0, 100, 40, 10);
    expect(pts[0]).toEqual(pts[pts.length - 1]);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(-1e-9);
      expect(x).toBeLessThanOrEqual(100 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(y).toBeLessThanOrEqual(40 + 1e-9);
    }
  });

  it('cuts a line into dashes and gaps', () => {
    const segs = dashes(
      [
        [0, 0],
        [20, 0],
      ],
      4,
      2,
    );
    expect(segs.map(([a, b]) => [a[0], b[0]])).toEqual([
      [0, 4],
      [6, 10],
      [12, 16],
      [18, 20],
    ]);
  });
});
