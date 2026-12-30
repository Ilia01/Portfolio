/** The sack as he appears on this page: posed by keys, carried by a track, drawn at a home spot. */
import { inbetween, mixPose, Trail, type Key } from "../sack/act";
import { body, brush, drawSack, REST, type P, type Pose } from "../sack/draw";
import { figure, PAL } from "../sack/kit";
import { FLOUR } from "../sack/stamp";
import { stamp } from "./pictures";
import type { Ctx } from "./shapes";
import { type Track } from "./stage";

/** stage units to one unit of the sack */
export const SIZE = 2.4;

export type Part = { poses: Pose[]; speed: P[] };

/** Poses for every frame. The arms trail behind wherever the track and the keys take him. */
export function act(
  keys: Key[] | ((f: number) => Pose),
  frames: number,
  travel?: Track,
  base: Pose = REST,
): Part {
  const at = typeof keys === "function" ? keys : inbetween(keys, base),
    trail = new Trail(),
    poses: Pose[] = [],
    speed: P[] = [];
  const places: P[] = [];
  for (let f = 0; f <= frames + 1; f++) {
    const p = at(Math.min(f, frames)),
      t = travel?.at(f);
    places.push([p.x + (t ? t.x / SIZE : 0), p.y + (t ? t.y / SIZE : 0)]);
    if (f > frames) break;
    const moved = trail.step({ ...p, x: places[f][0], y: places[f][1] });
    poses.push({ ...moved, x: p.x, y: p.y });
  }
  // no smear on the frame he stops dead
  for (let f = 0; f <= frames; f++) {
    const a = places[Math.max(0, f - 1)],
      b = places[f],
      c = places[f + 1],
      v: P = [b[0] - a[0], b[1] - a[1]],
      going = Math.hypot(c[0] - b[0], c[1] - b[1]);
    speed.push(Math.hypot(...v) > 90 || going < 1 ? [0, 0] : v);
  }
  return { poses, speed };
}
export const poseAt = (part: Part, f: number) =>
  part.poses[Math.max(0, Math.min(part.poses.length - 1, Math.round(f)))];

export type Him = {
  /** frame number, which picks the wobble of the line */
  n: number;
  speed?: P;
  /** leaning over about his feet, in radians */
  tilt?: number;
  /** how full he is: 1 is a full sack */
  girth?: number;
  lines?: boolean;
};
/** Draws him standing at home, in stage units. */
export function drawHim(
  x: Ctx,
  home: P,
  p: Pose,
  { n, speed = [0, 0], tilt = 0, girth = 1, lines = true }: Him,
) {
  x.save();
  x.translate(...home);
  if (girth > 0.98 && !tilt) figure(x, p, speed, n, SIZE, { lines });
  else {
    // a thinner sack is drawn as a longer one, scaled down
    const m = girth ** -0.617;
    x.translate(p.x * SIZE, p.y * SIZE);
    x.rotate(tilt);
    x.scale(SIZE / m, SIZE / m);
    drawSack(
      x,
      {
        ...p,
        x: 0,
        y: 0,
        h: p.h * m,
        lean: p.lean * m,
        bend: p.bend * m,
        ll: p.ll * m,
        rl: p.rl * m,
        lf: [p.lf[0] * m, p.lf[1] * m],
        rf: [p.rf[0] * m, p.rf[1] * m],
      },
      n,
      PAL,
      { stamp: FLOUR, line: m ** 0.8 },
    );
  }
  x.restore();
}

/** Where a hand is on the stage. */
export function hand(
  home: P,
  travel: Track | undefined,
  p: Pose,
  f: number,
  side: "left" | "right",
): P {
  const b = body(p),
    tip = side === "left" ? b.tl : b.tr,
    t = travel?.at(f);
  return [
    home[0] + (t?.x ?? 0) + tip[0] * SIZE,
    home[1] + (t?.y ?? 0) + tip[1] * SIZE,
  ];
}
/** how much of his face shows when he lies draped, and how much longer he lies than he stands */
export const CLOTH_FLAT = 0.45,
  CLOTH_SIZE = 1.25;
/**
 * Him with the flour out of him: a limp sheet lying about a point, turned by an angle, his printed
 * side to us. His corners are at both ends, bend is how far the middle is pushed up, and flat is how
 * much of his face shows: little when he is seen edge on.
 */
export function drawCloth(
  x: Ctx,
  [cx, cy]: P,
  angle: number,
  p: Partial<Pose>,
  n: number,
  flat = CLOTH_FLAT,
  size = CLOTH_SIZE,
) {
  const pose = { ...REST, la: -0.2, ra: -0.2, ...p, x: 0, y: 0 };
  x.save();
  x.translate(cx, cy);
  x.rotate(angle);
  x.scale(SIZE * size * flat, SIZE * size);
  x.translate(0, pose.h / 2);
  drawSack(
    x,
    { ...pose, bend: pose.bend / flat, lean: pose.lean / flat },
    n,
    PAL,
    { stamp: FLOUR },
  );
  x.restore();
}

/**
 * Him lying over the heap or the dough as an empty sheet: one limp shape, his two top corners at the
 * right end and his feet at the left. The top edge follows the dome under him, which is half wide at
 * the rim and high above it, with its crown at (cx, crown). ears lifts each top corner, 0..1; swing
 * throws the hem sideways; tight pulls it up as the dome grows.
 */
export function drawDrape(
  x: Ctx,
  cx: number,
  crown: number,
  half: number,
  high: number,
  n: number,
  { ears = [0, 0], swing = 0, tight = 0 } = {},
) {
  const REACH = 168,
    COUNT = 36,
    us = Array.from({ length: COUNT + 1 }, (_, k) => (k / COUNT) * 2 - 1),
    fall = (u: number) =>
      high *
      0.9 *
      (1 -
        Math.sqrt(
          1 - Math.min(0.97, Math.abs(u * REACH) / (half * 1.05)) ** 2,
        )),
    top = (u: number): P => [cx + u * REACH, crown + fall(u)],
    hem = (u: number): P => [
      cx + u * (REACH + 10) + swing * 7 * (1 - 0.5 * u * u),
      crown +
        fall(u) +
        (118 - 30 * tight) * (1 + 0.14 * (1 - u * u)) +
        (20 - 8 * tight) * Math.abs(Math.sin(Math.PI * (1.7 * u + 0.3))) +
        swing * 5 * Math.sin(u * 2 + 1),
    ],
    /** a point on him: along, -1..1, and down from the top edge, 0..1 */
    on = (u: number, v: number): P => {
      const a = top(u),
        b = hem(u);
      return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v];
    },
    add = ([px, py]: P, dx: number, dy: number): P => [px + dx, py + dy],
    upper = us.map(top),
    lower = us.map(hem).reverse(),
    // his top corners, limp unless he lifts them, and his feet
    earA = add(top(1), 40 - 6 * ears[0], 22 - 84 * ears[0]),
    earB = add(hem(1), 36 - 4 * ears[1], 10 - 70 * ears[1]),
    footA = add(hem(-1), -34, 12),
    footB = add(top(-1), -40, 20),
    right = [earA, add(on(1, 0.5), 6, -14 * (ears[0] + ears[1])), earB],
    left = [footA, add(on(-1, 0.5), -5, 4), footB],
    all = [...upper, ...right, ...lower, ...left];
  const trace = (pts: P[]) => {
    x.beginPath();
    pts.forEach((q, k) => (k ? x.lineTo(...q) : x.moveTo(...q)));
    x.closePath();
  };
  x.fillStyle = PAL.cloth;
  trace(all);
  x.fill();
  x.save();
  trace(all);
  x.clip();
  // shade on the right, under the fall of the cloth
  x.fillStyle = PAL.shade;
  trace([
    ...us
      .filter((u) => u > 0.05)
      .map((u) =>
        on(u, 0.52 + 0.16 * Math.sin(u * 5 + 0.6) - 0.3 * (u - 0.05)),
      ),
    add(earB, 40, 40),
    add(hem(0.05), 0, 40),
  ]);
  x.fill();
  // his name, lying along the dome
  x.fillStyle = PAL.stamp;
  x.beginPath();
  for (const ring of FLOUR)
    ring.forEach((q, k) => {
      const v = on(q[0] * 0.47 - 0.1, 0.5 + q[1] * 0.3);
      if (k) x.lineTo(...v);
      else x.moveTo(...v);
    });
  x.fill("evenodd");
  x.restore();
  x.fillStyle = PAL.ink;
  const o = { side: 1 },
    seed = n * 13 + 5;
  brush(x, [footB, ...upper, earA], 7, seed + 1, o);
  brush(x, right, 7, seed + 2, o);
  brush(x, [earB, ...lower, footA], 8, seed + 3, o);
  brush(x, left, 7, seed + 4, o);
  // folds running down from the crown
  [
    [-0.66, 0.62, -0.05],
    [-0.36, 0.8, -0.03],
    [0.12, 0.5, 0.03],
    [0.4, 0.74, 0.05],
    [0.62, 0.6, 0.06],
  ].forEach(([u, far, drift], k) =>
    brush(
      x,
      [0, 0.25, 0.5, 0.75, 1].map((t) =>
        on(u + drift * t * t, 0.07 + (far - 0.07 * tight) * t),
      ),
      4.6,
      seed + 20 + k,
      { from: 0.9, to: 0.05 },
    ),
  );
  // the sewn edge, by his top corners
  for (let k = 0; k < 6; k++)
    brush(
      x,
      [0.1, 0.16, 0.22].map((t) =>
        on(0.83 - 0.03 * Math.sin(k), 0.06 + k * 0.15 + t * 0.4),
      ),
      3.6,
      seed + 40 + k,
      { from: 0.8, to: 0.7 },
    );
}

/** One way of moving until a frame, then another, with a few frames to get from one to the other. */
export const then =
  (a: (f: number) => Pose, at: number, b: (f: number) => Pose, over = 4) =>
  (f: number): Pose =>
    f <= at - over
      ? a(f)
      : f >= at
        ? b(f)
        : mixPose(a(f), b(f), (f - at + over) / over);

export const STACK_LOAF = [260, 99];
/**
 * Loaves carried on his head, the first one lowest. sway leans the pile over, more the higher up,
 * and squash presses it down on to him.
 */
export function drawStack(
  x: Ctx,
  [cx, cy]: P,
  loaves: string[],
  sway = 0,
  squash = 0,
) {
  loaves.forEach((name, i) => {
    const up = 22 + i * 34 * (1 - squash * 0.3);
    stamp(
      x,
      name,
      [cx + sway * (i + 0.6) * 16, cy - up, ...STACK_LOAF],
      sway * 0.12 * (i + 1) + (i % 2 ? 0.03 : -0.04),
      1 + squash * 0.08,
      1 - squash * 0.18,
    );
  });
}

/** A point of him on the stage when he leans over about his feet: across (-1..1) and up (0..1) his body. */
export function spot(
  home: P,
  p: Pose,
  tilt: number,
  across: number,
  up: number,
): P {
  return turned(home, p, tilt, body(p).at(across, up));
}
/** The tip of one of his top corners. */
export function corner(
  home: P,
  p: Pose,
  tilt: number,
  side: "left" | "right",
): P {
  const b = body(p);
  return turned(home, p, tilt, side === "left" ? b.tl : b.tr);
}
function turned(home: P, p: Pose, tilt: number, at: P): P {
  const dx = (at[0] - p.x) * SIZE,
    dy = (at[1] - p.y) * SIZE,
    c = Math.cos(tilt),
    s = Math.sin(tilt);
  return [
    home[0] + p.x * SIZE + dx * c - dy * s,
    home[1] + p.y * SIZE + dx * s + dy * c,
  ];
}
/** A small flame on a point, and the black it leaves. */
export function drawFlame(x: Ctx, [cx, cy]: P, n: number, size = 1) {
  const lick = 1 + 0.18 * Math.sin(n * 2.3);
  stamp(
    x,
    n % 4 < 2 ? "flame-1" : "flame-2",
    [cx, cy - 34 * size * lick, 50 * size, 81 * size * lick],
    0.12 * Math.sin(n * 1.7),
  );
}
