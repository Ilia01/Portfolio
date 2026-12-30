import { inbetween, type Key } from "./act";
import { body, REST, type P, type Pose } from "./draw";
import { clamp, io } from "./kit";

/** Poses he comes back to while he films, and the sums for putting a corner or a foot where it has to be. */

const { sin, PI, hypot, max, floor, atan2 } = Math;

export const mirror = (p: Pose): Pose => ({
  ...p,
  x: -p.x,
  rot: -p.rot,
  lean: -p.lean,
  bend: -p.bend,
  turn: -p.turn,
  la: p.ra,
  ra: p.la,
  ll: p.rl,
  rl: p.ll,
  lc: p.rc,
  rc: p.lc,
  lf: [-p.rf[0], p.rf[1]],
  rf: [-p.lf[0], p.lf[1]],
});

/** Turns and stretches one arm until its tip is on a point. */
export function reach(p: Pose, side: -1 | 1, [tx, ty]: P): Pose {
  let ang = side < 0 ? p.la : p.ra,
    len = side < 0 ? p.ll : p.rl,
    q = p;
  for (let i = 0; i < 7; i++) {
    q =
      side < 0
        ? { ...p, la: ang, ll: len, lc: 0 }
        : { ...p, ra: ang, rl: len, rc: 0 };
    const b = body(q),
      tip = side < 0 ? b.tl : b.tr,
      base = b.at(side * 0.92, 0.95),
      vx = tip[0] - base[0],
      vy = tip[1] - base[1],
      wx = tx - base[0],
      wy = ty - base[1];
    if (hypot(tip[0] - tx, tip[1] - ty) < 0.4) break;
    len = clamp((len * hypot(wx, wy)) / max(1, hypot(vx, vy)), 9, 84);
    let d = atan2(wy, wx) - atan2(vy, vx);
    if (d > PI) d -= 2 * PI;
    if (d < -PI) d += 2 * PI;
    ang = clamp(ang - side * d * 0.9, -1.3, 1.9);
  }
  return q;
}

/** Feet for a distance covered. A foot stays where it was put down until it is picked up again. */
export function feet(
  dist: number,
  L: number,
  lift: number,
  dir: number,
): [P, P, number] {
  const c = dist / (4 * L),
    ph = c - floor(c),
    one = (o: number): P => {
      const s = (ph + o) % 1;
      if (s < 0.5) return [dir * (L - 4 * L * s), 0];
      const t = (s - 0.5) / 0.5;
      return [dir * (-L + 2 * L * io(t)), -lift * sin(PI * t)];
    };
  return [one(0), one(0.5), ph];
}

export const K = (keys: Key[], base: Pose = REST) => inbetween(keys, base);
/** sat down */
export const SIT: Partial<Pose> = {
  h: 66,
  bottom: 1.24,
  top: 1.02,
  la: -0.2,
  ra: -0.2,
  lf: [-6, 0],
  rf: [6, 0],
};

/** how far the rope comes down for one picture */
export const PULL = 110;
/** sitting with a strip held up to the light and the watch in the other corner */
export const TIME: Partial<Pose> = {
  ...SIT,
  h: 72,
  turn: -0.8,
  la: 1.5,
  ll: 46,
  ra: 0.3,
  lean: 7,
  bend: -3,
};
/** head under the cloth, one corner on the crank */
export const CRANK: Partial<Pose> = {
  h: 92,
  lean: -26,
  bend: 7,
  turn: -1.0,
  la: 0.1,
  ra: 0.55,
  bottom: 1.04,
  top: 1,
  lf: [0, 0],
  rf: [0, 0],
  rot: 0,
};
