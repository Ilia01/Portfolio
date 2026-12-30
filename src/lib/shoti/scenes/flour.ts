/** Scene 1. He empties himself into the bowl. */
import type { Key } from "../../sack/act";
import { brush, drawPuff, rng, wobble, type P } from "../../sack/draw";
import { PAL } from "../../sack/kit";
import { act, arrive, drawDust, drawHim, poseAt, SIZE } from "../actor";
import type { Ctx } from "../shapes";
import {
  GROUND,
  keyed,
  Track,
  twos,
  type Cue,
  type Scene,
  type View,
} from "../stage";

const FRAMES = 176;
export const LETTERS = [-318, -106, 116, 316];
export const BOWL: P = [-90, GROUND - 93];
export const PILE: P = [-90, 65];
export const HOME: P = [252, GROUND];
/** where his feet stand on the rim of the bowl */
const RIM: P = [91, 108];

const LETTER_FALL = 22,
  LETTER_GAP = 3,
  /** a bounce first touches down this far through */
  FIRST_BOUNCE = 8;
const TITLE_UP = 27;
const SLIDE = 6,
  ARRIVE = 34,
  LOOK = 52,
  LOOK_AGAIN = 57,
  JUMP = 67,
  PERCH = 78,
  TIP = 95;
/** the frame each shake comes down on; nothing is left for the last one */
const SHAKES = [102, 112, 121, 129, 137];
const PUZZLED = 146,
  SIGH = 152,
  FLOP = 157,
  HANG = 166;
const FILL = [0.45, 0.68, 0.86, 1];

export const cues: Cue[] = [
  ...LETTERS.map((x, i) => ({
    f: i * LETTER_GAP + FIRST_BOUNCE,
    type: "letter",
    i,
    v: 1,
    x: x / 450,
  })),
  { f: SLIDE, type: "slide", n: 14, x: -0.6 },
  { f: ARRIVE, type: "land", v: 0.9, x: 0.55 },
  { f: LOOK, type: "look", v: 0.6, x: 0.4 },
  { f: LOOK_AGAIN, type: "look", v: 0.8, x: 0.4 },
  { f: JUMP, type: "hop", v: 0.8, x: 0.5 },
  { f: PERCH, type: "land", v: 0.5, x: 0.25 },
  ...SHAKES.map((f, i) => ({ f, type: "shake", v: 1 - i * 0.12, x: 0 })),
  ...SHAKES.slice(0, 4).map((f, i) => ({
    f: f + 1,
    type: "pour",
    n: 9 - i,
    v: 1 - i * 0.2,
    x: -0.15,
  })),
  { f: PUZZLED, type: "look", v: 0.5, x: 0 },
  { f: SIGH, type: "sigh", n: 14, v: 0.8, x: 0.1 },
];

const keys: Key[] = [
  ...arrive(ARRIVE, -1),
  [48, { h: 88, lean: 8, bend: 3, la: 0, ra: 0, turn: -0.3 }, "in"],
  [
    LOOK,
    {
      h: 120,
      lean: -50,
      bend: 10,
      bottom: 0.9,
      top: 0.94,
      la: -0.35,
      ra: -0.8,
      ll: 36,
      turn: -0.75,
      lf: [0, 0],
      rf: [3, 0],
    },
    "out",
  ],
  [55, { h: 116, lean: -44, la: -0.2 }],
  [LOOK_AGAIN, { h: 122, lean: -62, bend: 14, la: -0.5 }, "out"],
  [61, { h: 120, lean: -59 }],
  [
    64,
    {
      h: 100,
      lean: 0,
      bend: 0,
      bottom: 1,
      top: 1,
      la: 0.35,
      ra: 0.35,
      ll: 29,
      turn: -0.35,
      rf: [0, 0],
    },
    "out",
  ],
  [
    66,
    {
      h: 64,
      lean: 12,
      bend: 6,
      bottom: 1.22,
      top: 1.1,
      la: -0.8,
      ra: -0.8,
    },
    "in",
  ],
  [
    JUMP,
    {
      h: 138,
      lean: -24,
      bend: -2,
      bottom: 0.76,
      top: 0.86,
      la: -1.05,
      ra: -1.05,
      lf: [6, 8],
      rf: [6, 6],
    },
    "out",
  ],
  [
    73,
    {
      h: 92,
      lean: -4,
      bend: 5,
      bottom: 1,
      top: 1,
      la: 0.4,
      ra: 0.4,
      lf: [4, -6],
      rf: [-4, -7],
    },
  ],
  [
    77,
    { h: 120, lean: 5, bottom: 0.82, la: 1.2, ra: 1.2, lf: [0, 6], rf: [0, 6] },
    "even",
  ],
  [
    PERCH,
    {
      h: 72,
      bottom: 0.9,
      top: 1.06,
      lean: -8,
      bend: 0,
      la: 0.2,
      ra: 0.2,
      lf: [9, 0],
      rf: [-9, 0],
    },
    "out",
  ],
  [81, { h: 106, lean: -20, bottom: 0.8, top: 1, la: 1.15, ra: -0.5 }],
  [84, { h: 99, lean: 15, la: -0.5, ra: 1.2 }],
  [87, { h: 101, lean: -5, la: 0.7, ra: 0.7 }],
  [90, { h: 96, lean: 7, la: 0.1, ra: 0.1, turn: -0.5 }, "in"],
  [TIP, { h: 108, lean: -4, la: 0.9, ra: 0.9, top: 0.95 }, "out"],
  [99, { h: 100, lean: -12, bend: 7, top: 1.05 }],
  ...SHAKES.flatMap((f, i): Key[] => [
    [
      f - 3,
      { h: 104 - i * 3, top: 0.92, la: 0.3, ra: 0.3, lean: 12, bend: -6 },
      "in",
    ],
    [
      f,
      { h: 90 - i * 3, top: 1.25, la: 1.3, ra: 1.3, lean: -26, bend: 12 },
      "out",
    ],
    [f + 2, { h: 106 - i * 4, top: 0.9, la: 0.5, ra: 0.5, lean: 4, bend: -2 }],
    [f + 5, { h: 99 - i * 4, top: 1.05, la: 0.8, ra: 0.8, lean: -12, bend: 7 }],
  ]),
  [PUZZLED - 2, { h: 84, la: 0.7, ra: 0.7 }],
  [PUZZLED, { h: 92, top: 1.1, la: 0.2, ra: 1.0, lean: -6 }, "out"],
  [SIGH - 1, { h: 90, top: 1.05, lean: -4 }, "in"],
  [
    FLOP,
    { h: 92, top: 0.9, lean: 14, bend: 36, la: -0.6, ra: -0.9, ll: 26, rl: 26 },
    "both",
  ],
  [
    HANG,
    {
      x: 5.8,
      y: 53,
      h: 75,
      lean: 44,
      bend: 72,
      top: 1.25,
      bottom: 1.3,
      la: -1.1,
      ra: -1.3,
      ll: 20,
      rl: 20,
      lf: [-2, 0],
      rf: [2, 0],
    },
    "out",
  ],
  [HANG + 4, { y: 49, bend: 68 }],
  [HANG + 8, { y: 53, bend: 72 }],
];

const tilt = keyed([
  [90, 0],
  [92, 0.16],
  [TIP, -0.98],
  [97, -0.76],
  [99, -0.82],
  ...SHAKES.flatMap((f, i): [number, number][] => [
    [f - 3, -0.55],
    [f, -1.06 + i * 0.03],
    [f + 2, -0.68],
    [f + 5, -0.82],
  ]),
  [PUZZLED - 2, -0.82],
  [PUZZLED, -0.62],
  [SIGH - 1, -0.66],
  [FLOP, -1.3],
  [HANG, -1.12],
]);
/** how full he is: a good part goes with every shake, and the empty cloth spreads flat */
const girth = keyed([
  [SHAKES[0], 1],
  [SHAKES[0] + 3, 0.8],
  [SHAKES[1], 0.8],
  [SHAKES[1] + 3, 0.62],
  [SHAKES[2], 0.62],
  [SHAKES[2] + 3, 0.48],
  [SHAKES[3], 0.48],
  [SHAKES[3] + 3, 0.36],
  [SIGH, 0.34],
  [HANG, 0.44],
]);

function make(view: View) {
  const sack = new Track({ x: view.w + 190 - HOME[0], y: -200 })
    .to(20, ARRIVE, { x: 0 })
    .to(20, 26, { y: -290 }, "power2.out")
    .to(26, ARRIVE, { y: 0 }, "power2.in")
    .to(JUMP, PERCH, { x: RIM[0] - HOME[0] })
    .to(JUMP, 74, { y: RIM[1] - HOME[1] - 96 }, "power2.out")
    .to(74, PERCH, { y: RIM[1] - HOME[1] }, "power2.in");
  const him = act(keys, FRAMES, sack);
  const drop = -(view.h + GROUND) * view.z;
  // once the letters are down the title shrinks to the top, and the rest plays large
  const top = (view.h + GROUND) * view.z - view.clear,
    small = Math.max(0.42, Math.min(1, (top - 540 * view.z) / 377)),
    up = view.z > 1.05 ? top - 717 * small : 0,
    title = new Track({ scaleX: 1 / view.z, scaleY: 1 / view.z });
  if (up > 0)
    title.to(
      TITLE_UP,
      TITLE_UP + 14,
      { scaleX: small / view.z, scaleY: small / view.z, y: -up / view.z },
      "power2.inOut",
    );
  const letter = (i: number) => {
    const f = i * LETTER_GAP,
      hit = f + FIRST_BOUNCE;
    return new Track({ y: drop })
      .to(f, f + LETTER_FALL, { y: 0 }, "bounce.out")
      .to(hit, hit + 1, { scaleY: 0.84, scaleX: 1.07 })
      .to(hit + 1, hit + 16, { scaleY: 1, scaleX: 1 }, "elastic.out(1,0.4)");
  };
  const bowl = new Track({ x: -(view.w + 320), rotation: -16 }).to(
    SLIDE,
    24,
    { x: 0, rotation: 0 },
    "back.out(1.3)",
  );
  const pile = new Track({ scaleX: 0, scaleY: 0 });
  FILL.forEach((k, i) =>
    pile.to(
      SHAKES[i] + 4,
      SHAKES[i] + 13,
      { scaleX: 0.5 + k * 0.5, scaleY: k },
      "back.out(2.5)",
    ),
  );
  pile
    .to(FLOP - 1, FLOP, { scaleY: 0.9 })
    .to(FLOP, FLOP + 14, { scaleY: 1 }, "elastic.out(1,0.4)");

  /** the top of him while he is tipped over the bowl */
  const mouth = (f: number): P => {
    const a = tilt(f),
      l = poseAt(him, f).h * SIZE;
    return [RIM[0] + Math.sin(a) * l, RIM[1] - Math.cos(a) * l];
  };
  /** where it lands: the floor of the bowl at first, then the top of the pile */
  const level = (i: number) => PILE[1] + 58 - (i ? 119 * FILL[i] * 0.8 : 20);

  /** Flour coming out from behind the front of him: narrow as it falls, wide again where it lands. */
  const drawStream = (x: Ctx, f: number) =>
    SHAKES.slice(0, 4).forEach((s, i) => {
      const age = f - s + 1;
      if (age < 0 || age > 9) return;
      const lip = mouth(Math.min(f, s + 3)),
        from: P = [lip[0] + 8, lip[1] + 34],
        to: P = [PILE[0] + 6, level(i) + 14],
        head = Math.min(1, (age + 0.6) / 3),
        tail = Math.max(0, (age - 3) / 6) ** 1.6,
        wide = 64 - i * 9,
        w1 = wobble(i * 9 + 3),
        w2 = wobble(i * 9 + 40),
        at = (t: number): P => [
          from[0] + (to[0] - from[0]) * t - 34 * Math.sin(Math.PI * t * 0.9),
          from[1] + (to[1] - from[1]) * t ** 1.7,
        ],
        half = (t: number) => {
          const k = (t - tail) / Math.max(0.05, head - tail),
            neck = 0.5 + 0.55 * (1 - t) ** 3,
            foot = head === 1 ? 0.95 * Math.max(0, t - 0.72) ** 1.3 * 5 : 0,
            thin = tail ? Math.min(1, k * 1.5) ** 0.7 : 1,
            nose = head < 1 ? Math.min(1, (1 - k) * 3 + 0.15) : 1;
          return (wide / 2) * (neck + foot) * thin * nose;
        },
        left: P[] = [],
        right: P[] = [],
        inner: P[] = [];
      for (let k = 0; k <= 30; k++) {
        const t = tail + ((head - tail) * k) / 30,
          [cx, cy] = at(t),
          h = half(t);
        // the torn edges run down with the flour
        left.push([cx - h * (1 + 0.2 * w1(t * 9 - f * 0.9 + 60)), cy]);
        right.push([cx + h * (1 + 0.2 * w2(t * 9 - f * 0.9 + 60)), cy]);
        if (k > 5 && k < 25) inner.push([cx + h * 0.3, cy]);
      }
      x.fillStyle = PAL.cloth;
      x.beginPath();
      [...left, ...[...right].reverse()].forEach((q, k) =>
        k ? x.lineTo(...q) : x.moveTo(...q),
      );
      x.fill();
      x.fillStyle = "#c3d8e4";
      brush(x, inner, wide * 0.16, i + 5, { from: 0.05, to: 0.05, rough: 0.5 });
      x.fillStyle = PAL.ink;
      brush(x, left.slice(0, 27), 5, i, { from: 0.5, to: 0.05, rough: 0.35 });
      brush(x, right.slice(0, 27), 6.5, i + 9, {
        from: 0.5,
        to: 0.05,
        rough: 0.35,
      });
      // loose flour keeping up with it
      x.fillStyle = PAL.cloth;
      const r = rng(i * 31 + 5);
      for (let k = 0; k < 10; k++) {
        const t = r() * 0.6 + age * 0.09,
          side = k % 2 ? 1 : -1,
          big = 2 + r() * 4;
        if (t < tail || t > head) continue;
        const [cx, cy] = at(t);
        x.beginPath();
        x.ellipse(
          cx + side * (half(t) + 5 + r() * 9 + age * 3),
          cy,
          big,
          big * 1.5,
          0,
          0,
          7,
        );
        x.fill();
      }
    });

  const drawCloth = (x: Ctx, f: number) => {
    const still = f >= FRAMES,
      at = Math.min(f, FRAMES),
      p = poseAt(him, at);
    x.save();
    x.translate(HOME[0] - RIM[0], HOME[1] - RIM[1]);
    drawStream(x, f);
    x.restore();
    drawHim(x, HOME, still ? { ...p, bend: p.bend + Math.sin(f / 11) } : p, {
      n: still ? twos(Math.floor(f / 2)) : at,
      speed: him.speed[at],
      tilt: at < 90 ? 0 : tilt(at),
      girth: girth(at),
    });
  };

  const drawFlour = (x: Ctx, f: number) => {
    let any = false;
    const puff = (
      px: number,
      py: number,
      size: number,
      from: number,
      len: number,
      seed: number,
    ) => {
      if (f < from || f >= from + len) return;
      any = true;
      drawPuff(x, px, py, size, (f - from) / len, f, seed, PAL);
    };
    puff(HOME[0], GROUND, 58, ARRIVE, 16, 3);
    puff(RIM[0], RIM[1], 30, PERCH, 12, 5);
    if (f >= SHAKES[4] - 1 && f < SHAKES[4] + 9) {
      // nothing left but a speck
      any = true;
      const m = mouth(SHAKES[4]),
        age = f - SHAKES[4] + 1;
      x.fillStyle = PAL.cloth;
      x.beginPath();
      x.ellipse(m[0] - 4 * age, m[1] + 6 * age + age * age, 5, 6, 0, 0, 7);
      x.fill();
    }
    SHAKES.slice(0, 4).forEach((s, i) => {
      if (f < s + 2 || f >= s + 11) return;
      any = true;
      // on the bare bowl it runs out flat, on the pile it runs down the sides
      drawDust(
        x,
        PILE[0] + 4,
        level(i) + 12,
        40 - i * 4,
        (f - s - 2) / 9,
        20 + i,
        1.7 - i * 0.12,
        i ? 0.16 + 0.32 * FILL[i - 1] : 0.02,
      );
    });
    puff(PILE[0] + 90, PILE[1] + 10, 50, FLOP, 16, 61);
    puff(RIM[0] + 6, RIM[1] - 6, 24, HANG + 2, 14, 62);
    return any;
  };

  return {
    tracks: [
      [".title", title],
      [".letter", letter],
      [".bowl", bowl],
      [".flour-pile", pile],
      [".sack", sack],
    ] as [string, Track | ((i: number) => Track)][],
    shown: (f: number) =>
      Math.hypot(...him.speed[f]) > 9 ||
      SHAKES.some((s) => f >= s - 3 && f <= s + 2)
        ? f
        : twos(f),
    draw: { sack: drawCloth, fx: drawFlour },
    rides: { sack },
    leave: [RIM[0] - 60, RIM[1]] as [number, number],
  };
}

export const flour: Scene = {
  name: "flour",
  frames: FRAMES,
  caption: 104,
  cues,
  fit: { w: 380, h: 540, most: 1.35 },
  make,
};
