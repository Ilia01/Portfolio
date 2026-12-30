/** The sack as he appears on this page: posed by keys, carried by a track, drawn at a home spot. */
import { inbetween, Trail, type Key } from "../sack/act";
import { body, drawSack, REST, rng, type P, type Pose } from "../sack/draw";
import { figure, PAL } from "../sack/kit";
import { FLOUR } from "../sack/stamp";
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

/** A standing pose keeps breathing once the scene is over. */
export function breathe(p: Pose, f: number): Pose {
  const a = (f / 24) * 2.1;
  return {
    ...p,
    h: p.h + 1.6 * Math.sin(a),
    top: p.top + 0.012 * Math.sin(a),
    la: p.la + 0.05 * Math.sin(a - 0.6),
    ra: p.ra + 0.05 * Math.sin(a - 0.6),
  };
}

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
/** The top of his head, for things that sit on it or pour out of it. */
export function crown(
  home: P,
  travel: Track | undefined,
  p: Pose,
  f: number,
): P {
  const top = body(p).at(0, 1),
    t = travel?.at(f);
  return [
    home[0] + (t?.x ?? 0) + top[0] * SIZE,
    home[1] + (t?.y ?? 0) + top[1] * SIZE,
  ];
}

/** Keys for the end of a jump in from the side: stretched, tucked, reaching, flat, and up again. */
export function arrive(land: number, dir: 1 | -1): Key[] {
  return [
    [
      0,
      {
        h: 122,
        lean: dir * 24,
        bottom: 0.8,
        top: 0.86,
        la: -1,
        ra: -1,
        turn: dir * 0.35,
        rot: dir * 0.25,
        lf: [-dir * 9, 8],
        rf: [-dir * 9, 5],
      },
      "hold",
    ],
    [land - 14, {}],
    [
      land - 7,
      {
        h: 90,
        lean: dir * 4,
        bend: -dir * 6,
        bottom: 1,
        top: 1.04,
        la: 0.3,
        ra: 0.3,
        lf: [4, -6],
        rf: [-5, -8],
        rot: -dir * 0.06,
      },
      "in",
    ],
    [
      land - 1,
      {
        h: 130,
        lean: -dir * 10,
        bend: 0,
        bottom: 0.8,
        top: 0.84,
        la: 1.2,
        ra: 1.2,
        lf: [dir * 5, 7],
        rf: [dir * 5, 7],
        rot: -dir * 0.1,
      },
      "even",
    ],
    [
      land,
      {
        h: 72,
        bottom: 1.2,
        top: 1.08,
        lean: dir * 5,
        la: -0.25,
        ra: -0.25,
        lf: [0, 0],
        rf: [0, 0],
        rot: 0,
      },
      "out",
    ],
    [
      land + 4,
      { h: 114, bottom: 0.9, top: 0.94, lean: dir * 2, la: 0.9, ra: 0.9 },
    ],
    [land + 8, { h: 96, bottom: 1.02, top: 1, la: 0.3, ra: 0.3, lean: 0 }],
    [land + 11, { h: 100, bottom: 1 }],
  ];
}

/** Dust thrown up low and wide: a few flat lobes that spread and shrink away. age runs 0..1. */
export function drawDust(
  x: Ctx,
  cx: number,
  cy: number,
  size: number,
  age: number,
  seed: number,
  spread = 1,
) {
  if (age < 0 || age >= 1) return;
  const r = rng(seed),
    out = 1 - (1 - age) ** 2,
    lobes = Array.from({ length: 7 }, (_, i) => {
      const side = (i - 3) / 3;
      return {
        x: cx + side * size * spread * (0.5 + out) + (r() - 0.5) * size * 0.2,
        y:
          cy -
          size * (0.12 + 0.25 * r()) * (0.4 + out) * (1 - Math.abs(side) * 0.6),
        r:
          size *
          (0.2 + 0.16 * r()) *
          (1 - Math.abs(side) * 0.35) *
          (1 - age ** 1.5),
      };
    });
  for (const [colour, more] of [
    [PAL.ink, 2.6],
    [PAL.cloth, 0],
  ] as const) {
    x.fillStyle = colour;
    for (const l of lobes) {
      if (l.r < 1.5) continue;
      x.beginPath();
      x.ellipse(l.x, l.y, l.r * 1.25 + more, l.r * 0.8 + more, 0, 0, 7);
      x.fill();
    }
  }
}
