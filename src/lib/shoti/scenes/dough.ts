/** Scene 2. He pulls the dough out until it is a shoti. */
import { inbetween, pace, type Key } from "../../sack/act";
import { brush, drawPuff, REST, type P, type Pose } from "../../sack/draw";
import { PAL } from "../../sack/kit";
import { act, breathe, drawDust, drawHim, hand, poseAt } from "../actor";
import {
  DOUGH,
  DOUGH_DARK,
  line,
  rawLoaf,
  solid,
  WHITE,
  type Ctx,
} from "../shapes";
import {
  GROUND,
  keyed,
  mix,
  ramp,
  Track,
  twos,
  type Cue,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 150;
/** how far the snap sends him */
const ROLL = 112;
export const HOME: P = [145, GROUND];
/** the ball as it lands, and the loaf it ends up as */
export const BALL: P = [-255, GROUND - 95];
export const LOAF: P = [-145, 207];
export const OTHERS: [x: number, y: number, tilt: number][] = [
  [-161, 131, -4],
  [-139, 57, 3],
];
export const DOUGH_BOX = [-105, 150, 800, 420];

const PLOP = 12,
  STEPS = [33, 39],
  GRAB = 46,
  PULL = 49,
  YANKED = 60,
  HAUL = 65,
  TAUT = 80,
  SNAP = 95,
  ROLLED = 105,
  SAT = 113,
  STACK = [123, 133];

export const cues: Cue[] = [
  { f: PLOP, type: "plop", v: 1, x: -0.45 },
  { f: PLOP + 1, type: "jiggle", n: 22, v: 0.8, x: -0.45 },
  { f: 13, type: "hop", v: 0.4, x: 0.35 },
  { f: 21, type: "land", v: 0.4, x: 0.35 },
  { f: 27, type: "look", v: 0.6, x: 0.35 },
  ...STEPS.map((f, i) => ({ f, type: "step", v: 0.7, x: 0.25 - i * 0.1 })),
  { f: GRAB, type: "grab", v: 0.8, x: -0.2 },
  { f: PULL, type: "stretch", n: 11, v: 0.6, x: -0.2 },
  { f: HAUL, type: "stretch", n: 30, v: 1, x: -0.1 },
  { f: SNAP, type: "snap", v: 1, x: -0.2 },
  { f: SNAP, type: "tumble", n: 18, v: 0.9, x: 0.6 },
  { f: ROLLED, type: "land", v: 0.7, x: 0.65 },
  { f: SAT, type: "land", v: 0.5, x: 0.7 },
  ...STACK.map((f, i) => ({ f, type: "plop", v: 0.55 + i * 0.1, x: -0.2 })),
];

const FACING: Pose = { ...REST, turn: -0.4 };
const before: Key[] = [
  [
    0,
    { h: 108, lean: 12, bend: 5, la: 1.25, ra: -0.5, rc: 0.8, rot: -0.12 },
    "hold",
  ],
  [7, {}, "in"],
  [11, { h: 98, lean: -6, bend: 0, rot: 0.03, la: 0.3, ra: 0.3 }, "even"],
  [13, { h: 122, lean: 6, bottom: 0.85, la: 1.3, ra: 1.3, rot: 0 }, "out"],
  [17, { h: 104, lean: 10, bottom: 1, la: 1.0, ra: 1.0 }, "in"],
  [20, { h: 118, lean: 4, bottom: 0.9, la: 1.2, ra: 1.2 }, "even"],
  [21, { h: 74, bottom: 1.2, top: 1.06, lean: 0, la: 0, ra: 0 }, "out"],
  [24, { h: 104, bottom: 0.96, top: 1, la: 0.5, ra: 0.5 }],
  [27, { h: 106, lean: -16, bend: -3, la: 0.2, ra: 0.5, turn: -0.65 }, "out"],
  [30, { h: 104, lean: -13 }],
];
const after: Key[] = [
  [42, { h: 96, lean: -12, la: 0.2, ra: 0.2, turn: -0.6 }, "both"],
  [
    GRAB,
    {
      h: 74,
      lean: -38,
      bend: -8,
      bottom: 1.1,
      la: -0.55,
      ra: -0.3,
      ll: 40,
      rl: 36,
      turn: -0.7,
    },
    "both",
  ],
  [PULL, { h: 68, lean: -42, bend: -10, la: -0.6, ra: -0.4 }, "in"],
  [
    56,
    {
      h: 96,
      lean: 22,
      bend: 12,
      bottom: 1.05,
      la: -0.15,
      ra: -0.3,
      ll: 44,
      rl: 42,
      lf: [-8, 0],
      rf: [6, 0],
    },
    "out",
  ],
  [YANKED, { h: 92, lean: 30, bend: 14 }, "in"],
  [63, { h: 100, lean: -10, bend: -2, lf: [0, 0], rf: [0, -5] }, "out"],
  [HAUL, { h: 86, lean: -16, bend: -4, rf: [0, 0] }, "in"],
  [
    74,
    {
      h: 90,
      lean: 40,
      bend: 16,
      la: 0.1,
      ra: -0.05,
      ll: 48,
      rl: 46,
      lf: [-10, 0],
      rf: [10, 0],
    },
    "out",
  ],
  [
    TAUT,
    { h: 80, lean: 62, bend: 16, bottom: 1.1, la: 0.3, ra: 0.2, rot: 0.1 },
  ],
  [
    SNAP - 1,
    { h: 72, lean: 70, bend: 14, ll: 56, rl: 54, rot: 0.16, lf: [-16, 0] },
    "even",
  ],
  [
    SNAP + 1,
    {
      h: 124,
      lean: 26,
      bend: 0,
      bottom: 0.84,
      la: 1.4,
      ra: 1.5,
      ll: 34,
      rl: 34,
      lf: [-9, -9],
      rf: [-3, -14],
      turn: -0.3,
    },
    "out",
  ],
  [
    SNAP + 5,
    {
      h: 76,
      lean: 0,
      bottom: 1.12,
      top: 1.12,
      la: 0.2,
      ra: 0.2,
      ll: 29,
      rl: 29,
      lf: [5, -8],
      rf: [-5, -8],
    },
  ],
  [ROLLED + 3, { h: 80 }, "both"],
  [
    SAT,
    {
      h: 62,
      lean: 12,
      bend: 6,
      bottom: 1.3,
      top: 1.05,
      la: -0.5,
      ra: -0.4,
      lf: [-17, -4],
      rf: [-12, -2],
      turn: -0.45,
    },
    "out",
  ],
  [SAT + 3, { h: 76, lean: 6, bottom: 1.2, la: 0.4, ra: 0.5 }],
  [SAT + 6, { h: 70, lean: -9, rot: 0.07, la: 0, ra: 0.1 }],
  [SAT + 10, { h: 72, lean: 7, rot: -0.05 }],
  [STACK[0], { h: 71, lean: -3, rot: 0.02 }, "hold"],
  [STACK[0] + 1, { h: 84, lean: 8, rot: 0, la: 1.0, ra: 1.1 }, "out"],
  [STACK[0] + 6, { h: 71, lean: 2, la: 0.1, ra: 0.2 }],
  [STACK[1], {}, "hold"],
  [STACK[1] + 1, { h: 80, lean: 7, la: 0.8, ra: 0.9 }, "out"],
  [STACK[1] + 7, { h: 70, lean: 3, la: -0.1, ra: 0 }],
  [STACK[1] + 12, { h: 72, lean: 0, la: -0.25, ra: -0.15 }],
];

/** How thick the dough is along its length, for each of the things it can be. */
const round = (s: number) => Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2));
const pulled = (s: number) =>
  (Math.exp(-(((s - 0.14) / 0.17) ** 2)) +
    0.2 +
    0.17 * Math.exp(-(((s - 0.96) / 0.05) ** 2))) *
  Math.min(1, Math.sqrt(s / 0.05), Math.sqrt((1 - s) / 0.02));
const pointed = (s: number) => Math.sin(Math.PI * s) ** 0.85;

type Dough = {
  a: P;
  b: P;
  thick: number;
  sag: number;
  /** 0 a ball, 1 pulled out from one end, 2 a shoti */
  kind: number;
  shiver?: number;
};
function paintDough(x: Ctx, d: Dough, n: number) {
  const top: P[] = [],
    under: P[] = [],
    mid: P[] = [],
    steps = 18,
    k = d.kind;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps,
      shape =
        k < 1 ? mix(round(s), pulled(s), k) : mix(pulled(s), pointed(s), k - 1),
      r = Math.max(2.5, d.thick * shape),
      cx = mix(d.a[0], d.b[0], s),
      cy =
        mix(d.a[1], d.b[1], s) +
        d.sag * Math.sin(Math.PI * s ** 0.8) +
        (d.shiver ?? 0) * Math.sin(s * 9 + n * 2.3) * Math.sin(Math.PI * s);
    mid.push([cx, cy - r * 0.5]);
    top.push([cx, cy - r]);
    under.push([cx, Math.min(GROUND - 3, cy + r)]);
  }
  solid(x, [...top, ...under.reverse().slice(1, -1)], {
    fill: DOUGH,
    dark: DOUGH_DARK,
    seed: 19 + n,
    w: 9,
    shade: [-0.02, -0.16],
    inside: () => {
      line(x, mid.slice(2, 8), 9, 6 + n, WHITE, { from: 0.1, to: 0.05 });
      line(x, mid.slice(11, 15), 5, 9 + n);
    },
  });
}

function make(view: View) {
  const sack = new Track()
    .to(13, 17, { y: -34 }, "power2.out")
    .to(17, 21, { y: 0 }, "power2.in")
    .to(30, 42, { x: -120 })
    .to(PULL, 58, { x: -44 }, "power2.out")
    .to(YANKED, 64, { x: -66 }, "sine.inOut")
    .to(HAUL, TAUT, { x: 80 }, "power2.out")
    .to(TAUT + 2, SNAP, { x: 46 }, "power1.in")
    .to(SNAP, SAT, { x: ROLL, rotation: 360 }, "power2.out")
    .to(SNAP, SNAP + 4, { y: -84 }, "power2.out")
    .to(SNAP + 4, ROLLED, { y: 0 }, "power2.in")
    .to(ROLLED, ROLLED + 3, { y: -26 }, "power2.out")
    .to(ROLLED + 3, SAT, { y: 0 }, "power2.in");
  const early = inbetween(before, FACING),
    late = inbetween(after, { ...early(30), x: 0 });
  const him = act(
    (f) => {
      if (f < 30) return early(f);
      if (f < 42) {
        const walk = pace(f - 30, 12, 12.5, -1);
        return { ...walk, h: walk.h + 2, turn: -0.5 };
      }
      const p = late(f);
      // straining against it
      return f > TAUT && f < SNAP
        ? {
            ...p,
            rot: p.rot + 0.025 * Math.sin(f * 2.6),
            lean: p.lean + 2 * Math.sin(f * 3.3),
          }
        : p;
    },
    FRAMES,
    sack,
  );
  const dough = new Track({ y: -(view.h + 320) })
    .to(2, PLOP, { y: 0 }, "power2.in")
    .to(PLOP, PLOP + 1, { scaleX: 1.42, scaleY: 0.52 })
    .to(PLOP + 1, PLOP + 26, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.3)")
    .to(SNAP, SNAP + 4, { y: -66 }, "power2.out")
    .to(SNAP + 4, SNAP + 9, { y: 0 }, "power2.in");
  const other = (i: number) => {
    const hit = STACK[i];
    return new Track({ y: -(view.h + 260) })
      .to(hit - 8, hit, { y: 0 }, "power2.in")
      .to(hit, hit + 1, { scaleX: 1.18, scaleY: 0.62 })
      .to(hit + 1, hit + 16, { scaleX: 1, scaleY: 1 }, "elastic.out(1,0.35)");
  };

  const grip = (f: number): P => {
    const [hx, hy] = hand(HOME, sack, poseAt(him, f), f, "left");
    return [hx + 4, hy + 2];
  };
  const left = keyed([
      [GRAB, BALL[0] - 105],
      [TAUT, BALL[0] - 190],
    ]),
    low = keyed([
      [GRAB, BALL[1]],
      [TAUT, GROUND - 46],
      [SNAP - 1, GROUND - 60],
    ]),
    thick = keyed([
      [GRAB, 95],
      [58, 84],
      [TAUT, 50],
      [SNAP - 1, 40],
    ]),
    sag = keyed([
      [GRAB, 0],
      [56, 46],
      [63, 64],
      [74, 30],
      [TAUT, 4],
    ]);
  /** springs back along its length once he has let go */
  const sprung = (f: number) => {
    const t = f - SNAP;
    return 1 + 0.34 * Math.exp(-t * 0.3) * Math.cos(t * 1.25);
  };
  const drawDough = (x: Ctx, f: number) => {
    const n = twos(f);
    if (f <= GRAB - 3)
      return paintDough(
        x,
        {
          a: [BALL[0] - 105, BALL[1]],
          b: [BALL[0] + 105, BALL[1]],
          thick: 95,
          sag: 0,
          kind: 0,
        },
        0,
      );
    if (f < SNAP) {
      const b: P =
        f < GRAB
          ? [
              mix(BALL[0] + 105, grip(GRAB)[0], ramp(f, GRAB - 3, GRAB)),
              mix(BALL[1], grip(GRAB)[1], ramp(f, GRAB - 3, GRAB)),
            ]
          : grip(f);
      return paintDough(
        x,
        {
          a: [left(f), low(f)],
          b,
          thick: thick(f),
          sag: sag(f),
          kind: ramp(f, GRAB - 3, 60) ** 0.7,
          shiver: f > TAUT ? 5 : 0,
        },
        f > TAUT ? f : n,
      );
    }
    const k = sprung(f);
    if (f < SNAP + 2) {
      // let go: two smeared drawings, streaked along the way it flies
      const from = grip(SNAP - 1),
        t = f - SNAP + 1,
        a: P = [left(SNAP) + 60 * t, low(SNAP) - 34 * t],
        b: P = [from[0] - 110 * t, from[1] + 30 * t];
      paintDough(x, { a, b, thick: 34 + 8 * t, sag: -10, kind: 1.6 }, f);
      x.fillStyle = WHITE;
      for (let i = 0; i < 5; i++) {
        const y = mix(a[1], b[1], 0.5) - 46 + i * 23;
        brush(
          x,
          [
            [b[0] + 20, y],
            [b[0] + 150 + i * 17, y - 12],
          ],
          i % 2 ? 9 : 5,
          f + i,
          { from: 0.8, to: 0.05 },
        );
      }
      return;
    }
    if (f < SNAP + 5) {
      const t = ramp(f, SNAP - 1, SNAP + 5),
        from = grip(SNAP - 1),
        half = 200 * k;
      return paintDough(
        x,
        {
          a: [mix(left(SNAP), LOAF[0] - half, t), mix(low(SNAP), LOAF[1], t)],
          b: [mix(from[0], LOAF[0] + half, t), mix(from[1], LOAF[1], t)],
          thick: mix(40, 58 / k, t),
          sag: 0,
          kind: 1 + t,
        },
        f,
      );
    }
    x.translate(LOAF[0], LOAF[1] + 58);
    x.scale(0.88 * k, 0.88 / k);
    x.translate(-250, -95 - 66);
    rawLoaf(x);
  };

  const drawSack = (x: Ctx, f: number) => {
    const at = Math.min(f, FRAMES),
      p = poseAt(him, at);
    drawHim(x, HOME, f >= FRAMES ? breathe(p, f) : p, {
      n: f,
      // he smears as he is thrown, not once he is turning over
      speed: f > SNAP + 2 && f < SAT ? [0, 0] : him.speed[at],
    });
  };
  const drawFx = (x: Ctx, f: number) => {
    let any = false;
    const puff = (
      px: number,
      py: number,
      size: number,
      from: number,
      len: number,
      seed: number,
      spread = 1,
    ) => {
      if (f < from || f >= from + len) return;
      any = true;
      drawPuff(x, px, py, size, (f - from) / len, f, seed, PAL, { spread });
    };
    puff(BALL[0], GROUND, 110, PLOP, 18, 2, 1.5);
    puff(HOME[0], GROUND, 30, 21, 10, 3);
    for (let s = TAUT + 2; s < SNAP; s += 4)
      puff(HOME[0] + sack.at(s).x - 20, GROUND, 26, s, 9, s);
    puff(BALL[0] - 120, GROUND - 20, 70, SNAP, 14, 5);
    puff(HOME[0] + sack.at(ROLLED).x, GROUND, 60, ROLLED, 14, 6);
    puff(HOME[0] + ROLL, GROUND, 44, SAT, 12, 7);
    // a little dust squeezed out sideways as each loaf lands
    STACK.forEach((s, i) => {
      if (f < s || f >= s + 9) return;
      any = true;
      for (const side of [-1, 1])
        drawDust(
          x,
          LOAF[0] + side * 200,
          OTHERS[i][1] + 52,
          30,
          (f - s) / 9,
          8 + i + side,
          0.8,
        );
    });
    return any;
  };

  return {
    tracks: [
      [".dough", dough],
      [".shoti", other],
      [".sack", sack],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      (f > TAUT && f < SAT) || Math.hypot(...him.speed[f]) > 9 ? f : twos(f),
    draw: { dough: drawDough, sack: drawSack, fx: drawFx },
    rides: { sack, dough },
    leave: [HOME[0] + ROLL, GROUND - 80] as [number, number],
  };
}

export const dough: Scene = {
  name: "dough",
  frames: FRAMES,
  caption: 62,
  cues,
  fit: { w: 485, h: 420, most: 1.7 },
  make,
};
