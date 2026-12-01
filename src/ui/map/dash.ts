/** Dashed outlines for the map (Pixi has no dashed strokes). Pure; tested in Node. */

export type Point = [number, number];

/** Points along a rounded rectangle, clockwise from the top-left corner's end. */
export function roundedRectPoints(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  arcSteps = 6,
): Point[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const pts: Point[] = [];
  const arc = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= arcSteps; i++) {
      const a = from + (Math.PI / 2) * (i / arcSteps);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  };
  arc(x + w - rr, y + rr, -Math.PI / 2);
  arc(x + w - rr, y + h - rr, 0);
  arc(x + rr, y + h - rr, Math.PI / 2);
  arc(x + rr, y + rr, Math.PI);
  pts.push(pts[0] as Point);
  return pts;
}

/** Split a polyline into dash segments of `dash` length with `gap` between. */
export function dashes(points: readonly Point[], dash: number, gap: number): Array<[Point, Point]> {
  const out: Array<[Point, Point]> = [];
  let drawing = true;
  let left = dash;
  for (let i = 1; i < points.length; i++) {
    let [ax, ay] = points[i - 1] as Point;
    const [bx, by] = points[i] as Point;
    let len = Math.hypot(bx - ax, by - ay);
    while (len > 0) {
      const take = Math.min(left, len);
      const t = take / len;
      const nx = ax + (bx - ax) * t;
      const ny = ay + (by - ay) * t;
      if (drawing)
        out.push([
          [ax, ay],
          [nx, ny],
        ]);
      ax = nx;
      ay = ny;
      len -= take;
      left -= take;
      if (left <= 1e-9) {
        drawing = !drawing;
        left = drawing ? dash : gap;
      }
    }
  }
  return out;
}
