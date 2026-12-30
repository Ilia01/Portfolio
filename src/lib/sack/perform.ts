import { drawSack, brush, REST, type P, type Pose } from "./draw";
import { clamp, figure, FPS, GHOST, io, PAL, RED, type Ctx } from "./kit";
import { FLOUR } from "./stamp";

/** He acts out a recorded movement: same start, same length, same easing. */

export type Move = {
  start: number;
  dur: number;
  /** offsets of everything that follows the same movement in turn */
  each: number[];
  /** how far through it is at a moment, 0 to 1, or past it when the easing overshoots */
  at: (t: number) => number;
  leaps: boolean;
  /** the easing by name, where it has one */
  ease?: string;
};
const { abs, exp, cos, max, min, sin, floor } = Math;

/** His pose at time t, standing at the left of his path. y is how far he is off the ground. */
export function poseAt(m: Move, t: number, dir = 1): Pose {
  const p = m.at(t),
    v = (m.at(t + 1 / FPS) - m.at(t - 1 / FPS)) / 2,
    since = t - m.start,
    left = since - m.dur;
  if (!m.leaps)
    return {
      ...REST,
      lean: clamp(v * 260, -28, 28),
      turn: clamp(v * 8, -0.8, 0.8),
      h: 100 + min(20, abs(v) * 90),
    };
  if (since < 0) {
    // gathers himself in the last few frames before he goes
    const k = io(1 + (since * FPS) / 8);
    return {
      ...REST,
      h: 100 - 42 * k,
      bottom: 1 + 0.2 * k,
      lean: -dir * 13 * k,
      bend: -dir * 7 * k,
      la: 0.35 - 1 * k,
      ra: 0.35 - 1 * k,
      turn: dir * 0.35 * k,
    };
  }
  if (left < 0) {
    const s = min(1, abs(v) * 7),
      u = clamp(p);
    return {
      ...REST,
      h: 100 + 32 * s,
      bottom: 1 - 0.24 * s,
      top: 1 - 0.16 * s,
      lean: dir * (30 * s - 10 * u),
      la: 0.5 - 1.5 * s * (1 - u) + 0.7 * u,
      ra: 0.5 - 1.5 * s * (1 - u) + 0.7 * u,
      turn: dir * 0.4,
      rot: dir * 0.3 * sin((u - 0.5) * 2) * (0.4 + s),
    };
  }
  // the faster he was still going, the harder he lands
  const hard = clamp(
      abs(m.at(m.start + m.dur) - m.at(m.start + m.dur - 1.5 / FPS)) * 5,
      0.12,
      1,
    ),
    f = left * FPS,
    q = exp(-f * 0.2) * cos(f * 0.62) * hard;
  return {
    ...REST,
    h: 100 - 56 * q,
    bottom: 1 + 0.34 * q,
    top: 1 + 0.2 * q,
    la: 0.35 - 0.4 * q,
    ra: 0.35 - 0.4 * q,
    lean: dir * 6 * q,
  };
}

export type Path = {
  x1: number;
  x2: number;
  ground: number;
  sc: number;
  high: number;
};
const spot = (m: Move, path: Path, t: number): P => {
  const p = m.at(t),
    u = clamp(p);
  return [
    path.x1 + (path.x2 - path.x1) * p,
    path.ground - (m.leaps ? path.high * 4 * u * (1 - u) : 0),
  ];
};

function one(x: Ctx, m: Move, path: Path, t: number, ghost: boolean) {
  const { sc } = path,
    [X, Y] = spot(m, path, t),
    [px, py] = spot(m, path, t - 1 / FPS),
    p = { ...poseAt(m, t), x: X / sc, y: Y / sc },
    n = floor((t * FPS) / 2) * 2;
  if (ghost) {
    x.save();
    x.scale(sc, sc);
    drawSack(x, p, n, GHOST, { line: 1.1, stamp: FLOUR });
    x.restore();
  } else
    figure(x, p, [(X - px) / sc, (Y - py) / sc], n, sc, {
      most: 1.3,
      reach: 0.45,
    });
}
/** The drawings he leaves, and a red tick for each frame along the way. */
export function drawPath(x: Ctx, m: Move, path: Path) {
  const frames = min(60, max(1, Math.round(m.dur * FPS))),
    step = max(2, Math.ceil(frames / 9)),
    pts: P[] = [];
  for (let f = 0; f <= frames; f++)
    pts.push(spot(m, path, m.start + (f / frames) * m.dur));
  for (let f = 0; f < frames; f += step)
    one(x, m, path, m.start + (f / frames) * m.dur, true);
  const mid = pts.map(([a, b]): P => [a, b - 48 * path.sc]);
  x.fillStyle = RED;
  brush(x, mid, 2, 3, { drift: 0.3, from: 0.8, to: 0.7 });
  mid.forEach(([a, b], i) => {
    const s = i % 2 ? 3.5 : 6;
    brush(
      x,
      [
        [a, b - s],
        [a, b],
        [a, b + s],
      ],
      2,
      i * 7,
      { from: 0.8, to: 0.7 },
    );
  });
}
export function drawMove(x: Ctx, m: Move, path: Path, t: number) {
  one(x, m, path, t, false);
}

/** Several things moving in turn: a row of him, each getting up when its turn comes. */
export function drawRow(x: Ctx, m: Move, path: Path, t: number) {
  const all = m.each.slice(0, 9),
    gap = min(210 * path.sc, (path.x2 - path.x1) / max(1, all.length - 1)),
    sc = min(path.sc, gap / 92);
  all.forEach((late, i) => {
    const p = m.at(t - late),
      v = p - m.at(t - late - 1 / FPS),
      h = max(9, 100 * p),
      q = clamp(1 - p);
    x.save();
    x.scale(sc, sc);
    drawSack(
      x,
      {
        ...REST,
        x: (path.x1 + i * gap) / sc,
        y: path.ground / sc,
        h,
        bottom: 1 - 0.38 * q,
        top: 1 - 0.38 * q,
        la: 0.35 + clamp(v * 6, -1, 1),
        ra: 0.35 + clamp(v * 6, -1, 1),
        ll: 29 - 14 * q,
        rl: 29 - 14 * q,
      },
      floor((t * FPS) / 2) * 2 + i,
      PAL,
      { stamp: p > 0.4 ? FLOUR : undefined, line: 1.1 },
    );
    x.restore();
  });
}
/** One small drawing of him, for a row of the sheet. */
export function drawSmall(
  x: Ctx,
  m: Move,
  t: number,
  X: number,
  Y: number,
  sc: number,
) {
  const p = poseAt(m, t),
    u = clamp(m.at(t)),
    up = m.leaps ? 4 * u * (1 - u) : 0;
  x.save();
  x.translate(X, Y - up * 5);
  x.scale(sc, sc);
  drawSack(x, { ...p, x: 0, y: 0 }, floor(t * FPS), PAL, { line: 1.9 });
  x.restore();
}
