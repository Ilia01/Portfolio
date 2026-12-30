/** Flour in the air: one shape with a torn edge, and loose flour around it. */
import { brush, rng, wobble, type P } from "../sack/draw";
import { PAL } from "../sack/kit";
import type { Ctx } from "./shapes";

export const FLOUR_SHADE = "#cfe0ea";
const fillShape = (x: Ctx, pts: P[]) => {
  x.beginPath();
  pts.forEach((q, k) => (k ? x.lineTo(...q) : x.moveTo(...q)));
  x.closePath();
  x.fill();
};

/**
 * Flour knocked out sideways by something landing: one low sheet with a torn top, curling up at both
 * ends, and loose flour flying off it. age runs 0..1; slope is how steeply the ground falls away.
 */
export function drawDust(
  x: Ctx,
  cx: number,
  cy: number,
  size: number,
  age: number,
  seed: number,
  spread = 1,
  slope = 0,
) {
  if (age < 0 || age >= 1) return;
  const out = 1 - (1 - age) ** 2.4,
    w = size * spread * (0.55 + 0.95 * out),
    h = size * Math.sin(Math.PI * (0.22 + 0.78 * age)) * (1 - 0.35 * age),
    torn = wobble(seed),
    fine = wobble(seed + 50),
    ground = (t: number) => cy + slope * w * Math.abs(t) ** 1.2,
    top: P[] = [],
    base: P[] = [];
  for (let k = 0; k <= 44; k++) {
    const t = k / 22 - 1,
      a = Math.abs(t),
      curl = Math.exp(-(((a - 0.62) / 0.26) ** 2)),
      up =
        (0.3 + 0.7 * curl) *
        (1 + 0.45 * torn(t * 5 + 9) + 0.16 * fine(t * 13 + 30)) *
        (1 - a ** 3);
    // the ends lean outwards as they rise
    top.push([
      cx + t * w * (1 + 0.22 * curl * (1 - a ** 3)),
      ground(t) - h * Math.max(0, up),
    ]);
    base.push([cx + t * w, ground(t) + 4 * (1 - a)]);
  }
  x.fillStyle = PAL.cloth;
  x.beginPath();
  [...top, ...base.reverse()].forEach((q, k) =>
    k ? x.lineTo(...q) : x.moveTo(...q),
  );
  x.fill();
  x.fillStyle = PAL.ink;
  brush(x, top, 5 * (1 - 0.65 * age), seed, {
    from: 0.05,
    to: 0.05,
    rough: 0.3,
  });
  drawSpecks(x, cx, cy, w, size, age, seed, slope);
}

/** Loose flour flying up and out on both sides of a point, w away from it. */
export function drawSpecks(
  x: Ctx,
  cx: number,
  cy: number,
  w: number,
  size: number,
  age: number,
  seed: number,
  slope = 0,
) {
  if (age < 0 || age >= 1) return;
  x.fillStyle = PAL.cloth;
  const r = rng(seed + 7);
  for (let k = 0; k < 16; k++) {
    const side = k % 2 ? 1 : -1,
      far = 0.45 + r() * 0.85,
      high = 0.5 + r() * 1.1,
      big = (0.02 + 0.045 * r()) * size * (1 - age ** 2),
      tilt = r() * 3;
    x.beginPath();
    x.ellipse(
      cx + side * w * far,
      cy + slope * w * far - size * high * 2.6 * age * (1.15 - age),
      big * 1.5,
      big,
      tilt,
      0,
      7,
    );
    x.fill();
  }
}

/** Flour running out in a stream, narrow as it falls. head and tail say how much of the way it covers, 0..1. */
export function drawStream(
  x: Ctx,
  from: P,
  to: P,
  head: number,
  tail: number,
  wide: number,
  n: number,
  seed: number,
) {
  if (head <= tail) return;
  const w1 = wobble(seed * 9 + 3),
    w2 = wobble(seed * 9 + 40),
    at = (t: number): P => [
      from[0] + (to[0] - from[0]) * t ** 0.8,
      from[1] + (to[1] - from[1]) * t ** 1.7,
    ],
    half = (t: number) => {
      const k = (t - tail) / Math.max(0.05, head - tail);
      return (
        (wide / 2) *
        (0.6 + 0.5 * (1 - t) ** 3) *
        Math.min(1, k * 2.5 + 0.1) *
        Math.min(1, (1 - k) * 3 + 0.2)
      );
    },
    left: P[] = [],
    right: P[] = [];
  for (let k = 0; k <= 24; k++) {
    const t = tail + ((head - tail) * k) / 24,
      [cx, cy] = at(t),
      h = half(t);
    left.push([cx - h * (1 + 0.3 * w1(t * 9 - n * 0.9 + 60)), cy]);
    right.push([cx + h * (1 + 0.3 * w2(t * 9 - n * 0.9 + 60)), cy]);
  }
  x.fillStyle = PAL.cloth;
  fillShape(x, [...left, ...[...right].reverse()]);
  x.fillStyle = PAL.ink;
  brush(x, left, wide * 0.09 + 2, seed, { from: 0.4, to: 0.05, rough: 0.35 });
  brush(x, right, wide * 0.11 + 2, seed + 9, {
    from: 0.4,
    to: 0.05,
    rough: 0.35,
  });
  x.fillStyle = PAL.cloth;
  const r = rng(seed * 31 + 5);
  for (let k = 0; k < 8; k++) {
    const t = tail + r() * (head - tail),
      side = k % 2 ? 1 : -1,
      big = wide * (0.04 + r() * 0.07),
      [cx, cy] = at(t);
    x.beginPath();
    x.ellipse(
      cx + side * (half(t) + wide * (0.15 + r() * 0.3)),
      cy + ((n * 7) % 13),
      big,
      big * 1.5,
      0,
      0,
      7,
    );
    x.fill();
  }
}

/**
 * A whole sackful in one lump, falling: heavy and round below, torn and trailing above.
 * w and h are its size; stretch pulls it long as it gathers speed.
 */
export function drawLump(
  x: Ctx,
  cx: number,
  cy: number,
  w: number,
  h: number,
  n: number,
  seed: number,
  stretch = 0,
) {
  const lumps = wobble(seed + n * 3),
    fine = wobble(seed + 70 + n * 5),
    pts: P[] = [];
  for (let k = 0; k < 56; k++) {
    const a = (k / 56) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      up = Math.max(0, -s),
      r = 1 + 0.1 * lumps(k / 7) + 0.045 * fine(k / 2.2) + up * 0.1 * fine(k);
    pts.push([
      cx + c * (w / 2) * r * (1 - 0.3 * stretch * up),
      cy + s * (h / 2) * r * (1 + up * (0.25 + 1.1 * stretch)),
    ]);
  }
  x.fillStyle = PAL.cloth;
  fillShape(x, pts);
  // weight shows on the under side
  x.fillStyle = FLOUR_SHADE;
  brush(
    x,
    pts
      .slice(1, 17)
      .map(([px, py]): P => [cx + (px - cx) * 0.74, cy + (py - cy) * 0.74]),
    w * 0.09,
    seed + 2,
    { from: 0.05, to: 0.05, rough: 0.5 },
  );
  x.fillStyle = PAL.ink;
  brush(x, [...pts.slice(44), ...pts.slice(0, 26)], w * 0.03 + 2.5, seed, {
    from: 0.05,
    to: 0.05,
    rough: 0.3,
    side: 0.6,
  });
  brush(x, pts.slice(26, 44), w * 0.02 + 1.5, seed + 1, {
    from: 0.05,
    to: 0.05,
    rough: 0.5,
  });
  // what cannot keep up with it
  x.fillStyle = PAL.cloth;
  const r = rng(seed + 11);
  for (let k = 0; k < 14; k++) {
    const px = cx + (r() - 0.5) * w * 0.9,
      py =
        cy - h * (0.55 + (0.5 + 1.6 * stretch) * r()) - ((n * 5 + k * 7) % 9),
      big = w * (0.015 + 0.035 * r());
    x.beginPath();
    x.ellipse(px, py, big, big * (1.4 + stretch), 0, 0, 7);
    x.fill();
  }
}

/**
 * Flour boiling up behind something: one round mass with a lobed, torn edge. size is how far it has
 * got, flat how much wider than tall it is.
 */
export function drawBillow(
  x: Ctx,
  cx: number,
  cy: number,
  size: number,
  n: number,
  seed: number,
  flat = 1.25,
) {
  if (size <= 2) return;
  const big = wobble(seed + n * 3),
    fine = wobble(seed + 31 + n * 7),
    edge: P[] = [];
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * Math.PI * 2,
      lobes = Math.abs(Math.sin(a * 4.5 + seed)) ** 0.6,
      r = size * (0.74 + 0.26 * lobes + 0.07 * big(k / 6) + 0.03 * fine(k / 2));
    edge.push([cx + Math.cos(a) * r * flat, cy + Math.sin(a) * r]);
  }
  x.fillStyle = PAL.cloth;
  fillShape(x, edge);
  x.fillStyle = FLOUR_SHADE;
  for (const [from, to, depth] of [
    [50, 66, 0.82],
    [72, 88, 0.6],
    [58, 70, 0.45],
  ])
    brush(
      x,
      edge
        .slice(from, to)
        .map(([px, py]): P => [cx + (px - cx) * depth, cy + (py - cy) * depth]),
      size * 0.05 + 2,
      seed + from,
      { from: 0.05, to: 0.05, rough: 0.5 },
    );
  x.fillStyle = PAL.ink;
  brush(x, edge, size * 0.012 + 3.5, seed + n, {
    from: 1,
    to: 1,
    rough: 0.3,
    side: 0.5,
  });
}

export type Hole = { x: number; y: number; r: number };
/**
 * Flour over the whole picture, with holes in it. The cloud is one mass of big round lobes with a
 * single line round it; near a hole the lobes shrink away. w and h are half the size of the picture.
 */
export function drawCloud(
  x: Ctx,
  w: number,
  h: number,
  holes: Hole[],
  n: number,
  seed: number,
) {
  const open = holes.filter((o) => o.r > 8);
  const cell = Math.max(150, Math.hypot(w, h) / 5.5),
    r = rng(seed + 3),
    boil = wobble(seed + n * 5),
    lobes: [x: number, y: number, r: number, i: number, edge: number][] = [];
  for (let gy = -1; gy * cell * 0.86 < 2 * h + cell; gy++)
    for (let gx = -1; gx * cell < 2 * w + cell; gx++) {
      const i = lobes.length,
        px = -w + (gx + (gy % 2 ? 0.5 : 0) + (r() - 0.5) * 0.3) * cell,
        py = -h + (gy * 0.86 + (r() - 0.5) * 0.3) * cell,
        big = cell * (0.7 + 0.16 * r()),
        // how far it is from the nearest hole, in lobes
        far = Math.min(
          9,
          ...open.map(
            (o) =>
              (Math.hypot(px - o.x, (py - o.y) * 1.15) - o.r) / (cell * 0.9),
          ),
        );
      if (far > 0.3)
        lobes.push([
          px,
          py,
          big * (0.45 + 0.55 * Math.min(1, far)),
          i,
          far < 1.8 ? 1 : 0,
        ]);
    }
  const blob = ([px, py, big, i]: number[], more: number) => {
    x.beginPath();
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2,
        rr = (big + more) * (1 + 0.05 * boil(k / 3 + i * 7));
      x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr * 0.92);
    }
    x.closePath();
    x.fill();
  };
  x.fillStyle = PAL.ink;
  // only the lobes at the edge of a hole carry the line
  lobes.forEach((l) => l[4] && blob(l, 7));
  x.fillStyle = PAL.cloth;
  lobes.forEach((l) => blob(l, 0));
  // a curl of shade in some of them
  x.fillStyle = FLOUR_SHADE;
  for (const [px, py, big, i] of lobes) {
    if (i % 3) continue;
    const arc: P[] = [];
    for (let a = 0.3; a < 2.2; a += 0.2)
      arc.push([px + Math.cos(a) * big * 0.66, py + Math.sin(a) * big * 0.6]);
    brush(x, arc, big * 0.1, seed + i, { from: 0.05, to: 0.05, rough: 0.4 });
  }
}

/** Loose flour coming down through the air after a cloud, in a part of the picture. */
export function drawFall(
  x: Ctx,
  [x0, y0, x1, y1]: number[],
  age: number,
  seed: number,
  count = 40,
) {
  if (age < 0 || age >= 1) return;
  const r = rng(seed);
  x.fillStyle = PAL.cloth;
  for (let i = 0; i < count; i++) {
    const px = x0 + r() * (x1 - x0),
      start = y0 + r() * (y1 - y0) * 0.8,
      speed = 0.25 + 0.5 * r(),
      big = (2 + 5 * r()) * (1 - age ** 2),
      sway = 14 * Math.sin(age * 5 + i);
    x.beginPath();
    x.ellipse(
      px + sway,
      start + (y1 - y0) * speed * age,
      big * 1.3,
      big,
      i,
      0,
      7,
    );
    x.fill();
  }
}
