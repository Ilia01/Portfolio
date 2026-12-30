import { bristle, brush, curve, type P } from "../draw";
import { PAL, type Ctx } from "../kit";

/** Things he uses on the easings page, drawn with his brush. */

const { cos, sin, PI } = Math;

/** a straight line in short steps, so the brush has somewhere to waver */
const along = (a: P, b: P): P[] => {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
  return Array.from({ length: n + 1 }, (_, i) => [
    a[0] + ((b[0] - a[0]) * i) / n,
    a[1] + ((b[1] - a[1]) * i) / n,
  ]);
};

export const ink = (
  x: Ctx,
  pts: P[],
  w: number,
  seed: number,
  opt: Parameters<typeof brush>[4] = {},
  colour = PAL.ink,
) => {
  x.fillStyle = colour;
  brush(
    x,
    pts.length > 2 ? curve(pts, 8) : along(pts[0], pts[1]),
    w,
    seed,
    opt,
  );
};
const trace = (x: Ctx, l: P[]) => {
  x.beginPath();
  l.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
  x.closePath();
};
const even = { from: 0.8, to: 0.8 };

/** A closed shape with straight sides: painted, shaded along the lower right, then inked. */
export function block(
  x: Ctx,
  pts: P[],
  seed: number,
  { fill = PAL.cloth, shade = PAL.shade, w = 4, by = 7 } = {},
) {
  x.save();
  trace(x, pts);
  x.fillStyle = shade;
  x.fill();
  x.clip();
  x.translate(-by, -by);
  trace(x, pts);
  x.fillStyle = fill;
  x.fill();
  x.restore();
  x.fillStyle = PAL.ink;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    brush(x, along(a, b), w, seed + i * 3, {
      ...even,
      drift: 1.1,
      side: 0.7,
    });
  });
}
/** The same for anything round: the points are joined with a curve. */
export function lump(
  x: Ctx,
  pts: P[],
  seed: number,
  { fill = PAL.cloth, shade = PAL.shade, w = 4, by = 7 } = {},
) {
  const l = curve([...pts, pts[0], pts[1]], 8).slice(4);
  x.save();
  trace(x, l);
  x.fillStyle = shade;
  x.fill();
  x.clip();
  x.translate(-by, -by);
  trace(x, l);
  x.fillStyle = fill;
  x.fill();
  x.restore();
  x.fillStyle = PAL.ink;
  brush(x, l, w, seed, { ...even, drift: 0.8, side: 0.7 });
  x.fillStyle = shade;
  bristle(x, l, w, seed + 5);
}
export const ring = (cx: number, cy: number, r: number, n = 14, ry = r): P[] =>
  Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * PI * 2;
    return [cx + cos(a) * r, cy + sin(a) * ry];
  });

/** A wheel that has turned by an angle. */
export function wheel(
  x: Ctx,
  cx: number,
  cy: number,
  r: number,
  turn: number,
  seed: number,
) {
  lump(x, ring(cx, cy, r, 12), seed, { w: r > 14 ? 4 : 3.2, by: r * 0.22 });
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * PI) / 3;
    ink(
      x,
      [
        [cx - cos(a) * r * 0.72, cy - sin(a) * r * 0.72],
        [cx + cos(a) * r * 0.72, cy + sin(a) * r * 0.72],
      ],
      r > 14 ? 2.6 : 2,
      seed + 9 + i,
      even,
    );
  }
}
